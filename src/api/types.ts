export type Organization = {
  id: string;
  slug: string;
  name: string;
};

export type Tenant = {
  id: string;
  name: string;
  deploy_token_set: boolean;
};

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    details: Record<string, unknown>;
  };
};
