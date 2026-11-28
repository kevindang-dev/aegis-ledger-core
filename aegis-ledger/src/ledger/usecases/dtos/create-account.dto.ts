import { AccountType } from '../../domain/entities/account.entity.js';

export interface CreateAccountInput {
  code: string;
  name: string;
  type: AccountType;
  currency: string;
  initialBalance?: string | undefined;
  allowNegativeBalance?: boolean | undefined;
}

export interface CreateAccountOutput {
  accountId: string;
  code: string;
  name: string;
  type: AccountType;
  currency: string;
  balanceMinorUnits: string;
  balanceFormatted: string;
  status: string;
  allowNegativeBalance: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}
