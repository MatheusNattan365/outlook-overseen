# 🚀 Estratégias de Escalabilidade

## 📊 Análise da Arquitetura Atual

### Limitações Identificadas

1. **Single Instance per User**: Uma instância monitora apenas um `TARGET_USER`
2. **In-Memory Queue**: Fila simples em memória (não persistente)
3. **Single Subscription**: Uma subscription por instância
4. **No Load Balancing**: Sem distribuição de carga
5. **No Persistence**: Estado perdido em restart

### Gargalos de Performance

```typescript
// Atual: Uma instância = Um usuário
const q: string[] = []; // ❌ Memória local
let activeSubscriptionId: string | null = null; // ❌ Estado global
```

## 🎯 Estratégias de Escalabilidade

### 1. Horizontal Scaling (Multi-Instância)

**Cenário**: 10-100 usuários

```yaml
# docker-compose.scale.yml
version: "3.9"
services:
  monitor-user-1:
    image: outlook-monitor
    environment:
      TARGET_USER: user1@empresa.com
      PORT: 3000
  
  monitor-user-2:
    image: outlook-monitor
    environment:
      TARGET_USER: user2@empresa.com
      PORT: 3001
  
  # ... até 100 usuários
```

**Vantagens:**
- ✅ Isolamento completo
- ✅ Fácil de implementar
- ✅ Falha de um não afeta outros

**Desvantagens:**
- ❌ Muitos recursos (RAM/CPU)
- ❌ Difícil de gerenciar 100+ containers
- ❌ Duplicação de código

### 2. Multi-Tenant Single Instance

**Cenário**: 100-1000 usuários

```typescript
// src/config-multi.ts
const schema = z.object({
  // Múltiplos usuários
  TARGET_USERS: z.string().transform(v => v.split(',')),
  // Pool de workers
  WORKER_CONCURRENCY: z.coerce.number().default(10),
  // Redis para fila
  REDIS_URL: z.string().url(),
});
```

```typescript
// src/subscriptions-multi.ts
class SubscriptionManager {
  private subscriptions = new Map<string, string>(); // user -> subscriptionId
  
  async ensureSubscriptions(users: string[]) {
    for (const user of users) {
      await this.ensureUserSubscription(user);
    }
  }
  
  async ensureUserSubscription(user: string) {
    const resource = `/users/${user}/mailFolders('Inbox')/messages`;
    // Criar subscription específica para este usuário
  }
}
```

### 3. Microservices Architecture

**Cenário**: 1000+ usuários

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   API Gateway   │    │  Subscription   │    │   Processing    │
│                 │    │    Service      │    │    Service      │
│ - Auth          │───▶│ - Manage subs   │───▶│ - Process msgs  │
│ - Rate limiting │    │ - Renewals      │    │ - Business logic│
│ - Load balance  │    │ - Health check  │    │ - Notifications │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│    Database     │    │      Redis      │    │   Message Bus   │
│                 │    │                 │    │                 │
│ - User config   │    │ - Queue jobs    │    │ - Event stream  │
│ - Subscriptions │    │ - Cache tokens  │    │ - Pub/Sub       │
│ - Audit logs    │    │ - Rate limits   │    │ - Dead letters  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### 4. Serverless Architecture

**Cenário**: Escala automática

```typescript
// Azure Functions / AWS Lambda
export const webhookHandler = async (context, req) => {
  const { resource } = req.body.value[0];
  
  // Enfileirar no Service Bus/SQS
  await queue.send({
    resource,
    timestamp: Date.now(),
    retryCount: 0
  });
  
  return { status: 202 };
};

export const messageProcessor = async (context, message) => {
  // Processar mensagem individual
  await processMessage(message.resource);
};
```

## 🛠️ Implementação por Etapas

### Fase 1: Multi-Tenant Básico (100 usuários)

```typescript
// 1. Refatorar config para múltiplos usuários
interface MultiTenantConfig {
  users: string[];
  maxConcurrency: number;
  queueType: 'memory' | 'redis';
}

// 2. Pool de subscriptions
class SubscriptionPool {
  private subscriptions = new Map<string, Subscription>();
  
  async addUser(email: string) {
    const sub = await createSubscription(email);
    this.subscriptions.set(email, sub);
  }
}

// 3. Worker pool
class WorkerPool {
  private workers: Worker[] = [];
  
  async processMessage(resource: string) {
    const worker = this.getAvailableWorker();
    return worker.process(resource);
  }
}
```

### Fase 2: Persistência e Confiabilidade (500 usuários)

```typescript
// 1. Redis para fila
import Bull from 'bull';

const messageQueue = new Bull('message processing', {
  redis: { host: 'redis', port: 6379 }
});

messageQueue.process('process-message', async (job) => {
  const { resource, userId } = job.data;
  await processMessage(resource, userId);
});

// 2. Database para estado
interface UserSubscription {
  userId: string;
  subscriptionId: string;
  expiresAt: Date;
  status: 'active' | 'expired' | 'failed';
}

// 3. Health monitoring
class HealthMonitor {
  async checkSubscriptions() {
    const expired = await db.subscriptions.findExpired();
    for (const sub of expired) {
      await this.renewSubscription(sub);
    }
  }
}
```

### Fase 3: Microservices (1000+ usuários)

```typescript
// Subscription Service
class SubscriptionService {
  async createSubscription(userId: string) {
    const sub = await graphClient.createSubscription({
      resource: `/users/${userId}/mailFolders('Inbox')/messages`,
      notificationUrl: `${config.WEBHOOK_BASE_URL}/webhook/${userId}`
    });
    
    await db.subscriptions.create({
      userId,
      subscriptionId: sub.id,
      expiresAt: sub.expirationDateTime
    });
  }
}

// Processing Service
class ProcessingService {
  async processMessage(resource: string, userId: string) {
    // Business logic específica por tenant
    const config = await this.getTenantConfig(userId);
    const message = await this.getMessage(resource);
    
    await this.applyBusinessRules(message, config);
    await this.sendNotifications(message, config);
  }
}
```

## 📈 Métricas de Performance

### Benchmarks por Estratégia

| Estratégia | Usuários | RAM/CPU | Latência | Throughput | Complexidade |
|------------|----------|---------|----------|------------|--------------|
| Multi-instância | 10-100 | Alto | Baixa | Médio | Baixa |
| Multi-tenant | 100-1K | Médio | Média | Alto | Média |
| Microservices | 1K+ | Baixo | Baixa | Muito Alto | Alta |
| Serverless | Ilimitado | Mínimo | Variável | Elástico | Média |

### Custos Estimados (AWS/Azure)

```
Multi-instância (100 usuários):
- 100 containers × $20/mês = $2,000/mês

Multi-tenant (1000 usuários):
- 5 instâncias × $100/mês = $500/mês
- Redis cluster = $200/mês
- Database = $300/mês
- Total: $1,000/mês

Serverless (10K usuários):
- Functions: $300/mês
- Service Bus: $200/mês
- Storage: $100/mês
- Total: $600/mês
```

## 🔧 Implementação Prática

### Opção 1: Refatoração Mínima (Recomendada)

```bash
# 1. Criar versão multi-tenant
git checkout -b multi-tenant

# 2. Modificar apenas config e subscriptions
# - src/config.ts: TARGET_USERS array
# - src/subscriptions.ts: Map de subscriptions
# - src/jobs/processor.ts: Redis queue

# 3. Deploy gradual
# - Migrar 10 usuários por vez
# - Monitorar performance
# - Rollback se necessário
```

### Opção 2: Kubernetes Scaling

```yaml
# k8s/outlook-monitor.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: outlook-monitor
spec:
  replicas: 10
  template:
    spec:
      containers:
      - name: monitor
        image: outlook-monitor:latest
        env:
        - name: TARGET_USER
          valueFrom:
            configMapKeyRef:
              name: user-config
              key: user-${POD_INDEX}
```

### Opção 3: Docker Swarm

```bash
# Escalar automaticamente
docker service create \
  --name outlook-monitor \
  --replicas 50 \
  --env-file .env \
  outlook-monitor:latest

# Auto-scale baseado em CPU
docker service update \
  --replicas-max-per-node 5 \
  outlook-monitor
```

## 🎯 Recomendação por Cenário

### Até 50 usuários
- **Estratégia**: Multi-instância com Docker Compose
- **Implementação**: Atual + orquestração
- **Tempo**: 1 semana

### 50-500 usuários
- **Estratégia**: Multi-tenant com Redis
- **Implementação**: Refatoração moderada
- **Tempo**: 2-3 semanas

### 500+ usuários
- **Estratégia**: Microservices + Kubernetes
- **Implementação**: Reescrita arquitetural
- **Tempo**: 2-3 meses

### Escala global
- **Estratégia**: Serverless + Event-driven
- **Implementação**: Cloud-native
- **Tempo**: 3-6 meses

## 📋 Próximos Passos

1. **Definir meta de usuários** (10, 100, 1000?)
2. **Escolher estratégia** baseada na meta
3. **Implementar MVP** da estratégia escolhida
4. **Testar com carga** simulada
5. **Monitorar e otimizar** em produção

Qual cenário se aplica ao seu caso?
