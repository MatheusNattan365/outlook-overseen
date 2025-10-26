import { Client } from "@microsoft/microsoft-graph-client";
import { getGraphToken, getAuthFlow } from "./msal.js";
import { moduleLogger } from "./logger.js";
import { cfg } from "./config.js";

const log = moduleLogger("folders");

// Create Graph client with authentication
const graphClient = Client.initWithMiddleware({
  authProvider: {
    getAccessToken: async () => {
      return await getGraphToken();
    }
  }
});

export interface MailFolder {
  id: string;
  displayName: string;
  parentFolderId?: string;
  childFolderCount: number;
  unreadItemCount: number;
  totalItemCount: number;
  wellKnownName?: string; // Será inferido pelo nome
}

function getBasePath(): string {
  const authFlow = getAuthFlow();
  if (authFlow === "application") {
    return `/users/${cfg.TARGET_USER}`;
  } else {
    return `/me`;
  }
}

/**
 * Infere o wellKnownName baseado no displayName da pasta
 */
function inferWellKnownName(displayName: string): string | undefined {
  const name = displayName.toLowerCase();
  
  // Mapeamento de nomes comuns para wellKnownName
  const wellKnownMap: Record<string, string> = {
    'inbox': 'inbox',
    'caixa de entrada': 'inbox',
    'sent items': 'sentitems',
    'itens enviados': 'sentitems',
    'drafts': 'drafts',
    'rascunhos': 'drafts',
    'deleted items': 'deleteditems',
    'itens excluídos': 'deleteditems',
    'junk email': 'junkemail',
    'lixo eletrônico': 'junkemail',
    'outbox': 'outbox',
    'caixa de saída': 'outbox',
    'archive': 'archive',
    'arquivo': 'archive'
  };
  
  return wellKnownMap[name];
}

/**
 * Adiciona wellKnownName inferido às pastas
 */
function enrichFoldersWithWellKnownNames(folders: MailFolder[]): MailFolder[] {
  return folders.map(folder => ({
    ...folder,
    wellKnownName: inferWellKnownName(folder.displayName)
  }));
}

/**
 * Lista todas as pastas de email disponíveis
 */
export async function listMailFolders(): Promise<MailFolder[]> {
  try {
    const basePath = getBasePath();
    log.info({ basePath }, "Listing mail folders");
    
    const response = await graphClient
      .api(`${basePath}/mailFolders`)
      .select('id,displayName,parentFolderId,childFolderCount,unreadItemCount,totalItemCount')
      .get();
    
    const folders = response.value || [];
    log.info({ count: folders.length }, "Mail folders retrieved");
    
    return enrichFoldersWithWellKnownNames(folders);
  } catch (error) {
    log.error({ error }, "Failed to list mail folders");
    throw error;
  }
}

/**
 * Lista pastas com hierarquia (incluindo subpastas)
 */
export async function listMailFoldersWithChildren(): Promise<MailFolder[]> {
  try {
    const basePath = getBasePath();
    log.info({ basePath }, "Listing mail folders with children");
    
    // Primeiro, obter pastas raiz
    const rootFolders = await listMailFolders();
    
    // Depois, obter subpastas para cada pasta que tem filhos
    const allFolders: MailFolder[] = [...rootFolders];
    
    for (const folder of rootFolders) {
      if (folder.childFolderCount > 0) {
        const childFolders = await getChildFolders(folder.id);
        allFolders.push(...childFolders);
      }
    }
    
    log.info({ totalCount: allFolders.length }, "All folders retrieved with children");
    return allFolders;
  } catch (error) {
    log.error({ error }, "Failed to list mail folders with children");
    throw error;
  }
}

/**
 * Obtém subpastas de uma pasta específica
 */
export async function getChildFolders(parentFolderId: string): Promise<MailFolder[]> {
  try {
    const basePath = getBasePath();
    
    const response = await graphClient
      .api(`${basePath}/mailFolders/${parentFolderId}/childFolders`)
      .select('id,displayName,parentFolderId,childFolderCount,unreadItemCount,totalItemCount')
      .get();
    
    const childFolders = response.value || [];
    
    // Enriquecer com wellKnownName
    const enrichedChildren = enrichFoldersWithWellKnownNames(childFolders);
    
    // Recursivamente obter subpastas das subpastas
    const allChildren: MailFolder[] = [...enrichedChildren];
    
    for (const child of childFolders) {
      if (child.childFolderCount > 0) {
        const grandChildren = await getChildFolders(child.id);
        allChildren.push(...grandChildren);
      }
    }
    
    return allChildren;
  } catch (error) {
    log.error({ error, parentFolderId }, "Failed to get child folders");
    throw error;
  }
}

/**
 * Busca pasta por nome (case-insensitive)
 */
export async function findFolderByName(folderName: string): Promise<MailFolder | null> {
  try {
    const allFolders = await listMailFoldersWithChildren();
    
    const folder = allFolders.find(f => 
      f.displayName.toLowerCase() === folderName.toLowerCase() ||
      f.wellKnownName?.toLowerCase() === folderName.toLowerCase()
    );
    
    if (folder) {
      log.info({ folderName, foundFolder: folder.displayName }, "Folder found by name");
    } else {
      log.warn({ folderName }, "Folder not found by name");
    }
    
    return folder || null;
  } catch (error) {
    log.error({ error, folderName }, "Failed to find folder by name");
    throw error;
  }
}

/**
 * Obtém detalhes de uma pasta específica
 */
export async function getFolderDetails(folderId: string): Promise<MailFolder> {
  try {
    const basePath = getBasePath();
    
    const folder = await graphClient
      .api(`${basePath}/mailFolders/${folderId}`)
      .select('id,displayName,parentFolderId,childFolderCount,unreadItemCount,totalItemCount')
      .get();
    
    log.info({ folderId, folderName: folder.displayName }, "Folder details retrieved");
    
    // Enriquecer com wellKnownName
    const enrichedFolder = {
      ...folder,
      wellKnownName: inferWellKnownName(folder.displayName)
    };
    
    return enrichedFolder;
  } catch (error) {
    log.error({ error, folderId }, "Failed to get folder details");
    throw error;
  }
}

/**
 * Obtém pastas bem conhecidas (Inbox, Sent Items, Drafts, etc.)
 */
export async function getWellKnownFolders(): Promise<MailFolder[]> {
  try {
    const allFolders = await listMailFolders();
    
    const wellKnownFolders = allFolders.filter(f => f.wellKnownName);
    
    log.info({ count: wellKnownFolders.length }, "Well-known folders retrieved");
    return wellKnownFolders;
  } catch (error) {
    log.error({ error }, "Failed to get well-known folders");
    throw error;
  }
}

/**
 * Formata lista de pastas para exibição hierárquica
 */
export function formatFoldersHierarchy(folders: MailFolder[]): string {
  const rootFolders = folders.filter(f => !f.parentFolderId);
  const childFolders = folders.filter(f => f.parentFolderId);
  
  let output = "📁 Available Mail Folders:\n\n";
  
  for (const root of rootFolders) {
    output += formatFolder(root, 0);
    output += formatChildFolders(root.id, childFolders, 1);
  }
  
  return output;
}

function formatFolder(folder: MailFolder, indent: number): string {
  const spaces = "  ".repeat(indent);
  const icon = folder.wellKnownName ? "📧" : "📁";
  const unread = folder.unreadItemCount > 0 ? ` (${folder.unreadItemCount} unread)` : "";
  
  return `${spaces}${icon} ${folder.displayName}${unread} [ID: ${folder.id}]\n`;
}

function formatChildFolders(parentId: string, allChildren: MailFolder[], indent: number): string {
  const children = allChildren.filter(f => f.parentFolderId === parentId);
  let output = "";
  
  for (const child of children) {
    output += formatFolder(child, indent);
    output += formatChildFolders(child.id, allChildren, indent + 1);
  }
  
  return output;
}

/**
 * Valida se uma pasta pode ser monitorada
 */
export async function validateFolderForMonitoring(folderId: string): Promise<{valid: boolean, reason?: string}> {
  try {
    const folder = await getFolderDetails(folderId);
    
    // Verificar se a pasta existe e tem mensagens
    if (!folder) {
      return { valid: false, reason: "Folder not found" };
    }
    
    // Pastas especiais que não devem ser monitoradas
    const excludedWellKnownNames = ['deleteditems', 'outbox', 'junkemail'];
    if (folder.wellKnownName && excludedWellKnownNames.includes(folder.wellKnownName.toLowerCase())) {
      return { valid: false, reason: `Folder '${folder.displayName}' is not suitable for monitoring` };
    }
    
    return { valid: true };
  } catch (error) {
    log.error({ error, folderId }, "Failed to validate folder for monitoring");
    return { valid: false, reason: "Failed to access folder" };
  }
}
