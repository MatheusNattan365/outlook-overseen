export type GraphSubscription = {
  id: string;
  resource: string;
  expirationDateTime: string;
  clientState?: string;
};

export type GraphNotification = {
  subscriptionId: string;
  changeType: "created" | "updated" | "deleted";
  resource: string;
  resourceData?: {
    id: string;
    odataType?: string;
  };
};

export type DeltaState = {
  deltaLink?: string;
  lastSync?: string;
};
