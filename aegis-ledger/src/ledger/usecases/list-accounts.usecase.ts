import { Result } from '../../common/domain/result.js';
import { ILedgerRepository } from './ports/ledger-repository.port.js';
import { AccountSummaryOutput, ListAccountsOutput } from './dtos/list-accounts.dto.js';

export class ListAccountsUseCase {
  constructor(private readonly ledgerRepository: ILedgerRepository) {}

  public async execute(): Promise<Result<ListAccountsOutput, Error>> {
    try {
      const [accounts, totals] = await Promise.all([
        this.ledgerRepository.listAccounts(),
        this.ledgerRepository.getLedgerTotals(),
      ]);

      const formattedAccounts: AccountSummaryOutput[] = accounts.map((account) => ({
        accountId: account.id,
        code: account.code,
        name: account.name,
        type: account.type,
        currency: account.currency.code,
        balanceMinorUnits: account.balance.amount.toString(),
        balanceFormatted: account.balance.toDecimalString(),
        status: account.status,
        allowNegativeBalance: account.allowNegativeBalance,
        version: account.version,
        createdAt: account.createdAt.toISOString(),
        updatedAt: account.updatedAt.toISOString(),
      }));

      const byCurrency = totals.byCurrency.map((item) => ({
        currency: item.currency,
        totalDebits: item.totalDebits.toString(),
        totalCredits: item.totalCredits.toString(),
        isBalanced: item.totalDebits === item.totalCredits,
      }));

      const isBalanced =
        totals.totalDebits === totals.totalCredits &&
        byCurrency.every((item) => item.isBalanced);

      return Result.ok({
        accounts: formattedAccounts,
        totalDebits: totals.totalDebits.toString(),
        totalCredits: totals.totalCredits.toString(),
        isBalanced,
        byCurrency,
      });
    } catch (err) {
      return Result.fail(err as Error);
    }
  }
}
