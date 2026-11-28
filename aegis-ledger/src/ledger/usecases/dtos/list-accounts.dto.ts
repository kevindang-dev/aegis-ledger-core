export interface AccountSummaryOutput {
  accountId: string;
  code: string;
  name: string;
  type: string;
  currency: string;
  balanceMinorUnits: string;
  balanceFormatted: string;
  status: string;
  allowNegativeBalance: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CurrencyBalanceSummary {
  currency: string;
  totalDebits: string;
  totalCredits: string;
  isBalanced: boolean;
}

export interface ListAccountsOutput {
  accounts: AccountSummaryOutput[];
  totalDebits: string;
  totalCredits: string;
  isBalanced: boolean;
  byCurrency: CurrencyBalanceSummary[];
}
