import { ValueObject } from '../../../common/domain/value-object.js';
import { Result } from '../../../common/domain/result.js';
import { Currency } from './currency.vo.js';
import { CurrencyMismatchError, ValidationDomainError } from '../exceptions/ledger.exceptions.js';

interface MoneyProps {
  amount: bigint;
  currency: Currency;
}

export class Money extends ValueObject<MoneyProps> {
  private constructor(props: MoneyProps) {
    super(props);
  }

  get amount(): bigint {
    return this.props.amount;
  }

  get currency(): Currency {
    return this.props.currency;
  }

  public static create(amount: bigint | number | string, currency: Currency): Result<Money> {
    try {
      let finalAmount: bigint;
      if (typeof amount === 'bigint') {
        finalAmount = amount;
      } else if (typeof amount === 'number') {
        if (!Number.isFinite(amount) || !Number.isInteger(amount)) {
          return Result.fail(
            new ValidationDomainError(
              `Floating point amounts are prohibited to avoid precision loss. Provide integer minor units: ${amount}`
            )
          );
        }
        finalAmount = BigInt(amount);
      } else if (typeof amount === 'string') {
        const trimmed = amount.trim();
        if (!/^-?\d+$/.test(trimmed)) {
          return Result.fail(
            new ValidationDomainError(
              `Invalid integer minor-unit amount: "${amount}". Must be a base-10 integer string.`
            )
          );
        }
        finalAmount = BigInt(trimmed);
      } else {
        return Result.fail(new ValidationDomainError('Invalid amount type for Money.'));
      }

      return Result.ok(new Money({ amount: finalAmount, currency }));
    } catch (err) {
      return Result.fail(new ValidationDomainError(`Failed to parse Money amount: ${(err as Error).message}`));
    }
  }

  public static zero(currency: Currency): Money {
    return new Money({ amount: 0n, currency });
  }

  public static fromDecimal(decimalStr: string, currency: Currency): Result<Money> {
    try {
      const trimmed = decimalStr.trim();
      if (!/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
        return Result.fail(new ValidationDomainError(`Invalid decimal format: ${decimalStr}`));
      }

      const parts = trimmed.split('.');
      const integerPart = parts[0]!;
      const fractionalPart = parts[1] ?? '';

      if (fractionalPart.length > currency.decimals) {
        return Result.fail(
          new ValidationDomainError(
            `Currency ${currency.code} supports up to ${currency.decimals} decimals, but received ${fractionalPart.length}`
          )
        );
      }

      const paddedFraction = fractionalPart.padEnd(currency.decimals, '0');
      const isNegative = integerPart.startsWith('-');
      const cleanInt = isNegative ? integerPart.slice(1) : integerPart;

      const totalMinorUnits =
        BigInt(cleanInt) * 10n ** BigInt(currency.decimals) +
        (paddedFraction.length > 0 ? BigInt(paddedFraction) : 0n);
      const signedAmount = isNegative ? -totalMinorUnits : totalMinorUnits;

      return Result.ok(new Money({ amount: signedAmount, currency }));
    } catch (err) {
      return Result.fail(new ValidationDomainError(`Failed to parse decimal into Money: ${(err as Error).message}`));
    }
  }

  public add(other: Money): Result<Money> {
    if (!this.currency.equals(other.currency)) {
      return Result.fail(
        new CurrencyMismatchError(this.currency.code, other.currency.code)
      );
    }
    return Result.ok(new Money({ amount: this.amount + other.amount, currency: this.currency }));
  }

  public subtract(other: Money): Result<Money> {
    if (!this.currency.equals(other.currency)) {
      return Result.fail(
        new CurrencyMismatchError(this.currency.code, other.currency.code)
      );
    }
    return Result.ok(new Money({ amount: this.amount - other.amount, currency: this.currency }));
  }

  public multiply(factor: bigint | number): Result<Money> {
    if (typeof factor === 'bigint') {
      return Result.ok(new Money({ amount: this.amount * factor, currency: this.currency }));
    }
    if (Number.isInteger(factor)) {
      return Result.ok(new Money({ amount: this.amount * BigInt(factor), currency: this.currency }));
    }
    return Result.fail(
      new ValidationDomainError('Multiplication requires an integer scalar to prevent fractional drift.')
    );
  }

  /**
   * Distributes money according to ratios without losing single minor units (pennies).
   * Remainder cents are allocated one by one to the largest remainder buckets (Largest Remainder Method).
   */
  public allocate(ratios: number[]): Result<Money[]> {
    if (ratios.length === 0) {
      return Result.fail(new ValidationDomainError('Cannot allocate to empty ratios.'));
    }
    if (this.isNegative()) {
      return Result.fail(new ValidationDomainError('Cannot allocate a negative Money amount.'));
    }

    for (const r of ratios) {
      if (!Number.isInteger(r) || r < 0) {
        return Result.fail(new ValidationDomainError(`Allocation ratio must be a non-negative integer. Received: ${r}`));
      }
    }

    const totalRatio = ratios.reduce((sum, r) => sum + r, 0);
    if (totalRatio <= 0) {
      return Result.fail(new ValidationDomainError('Total ratio sum must be strictly positive.'));
    }

    const totalBigRatio = BigInt(totalRatio);
    let remainder = this.amount;
    const results: bigint[] = [];
    const remainders: Array<{ index: number; mod: bigint }> = [];

    for (let i = 0; i < ratios.length; i++) {
      const numerator = this.amount * BigInt(ratios[i]!);
      const share = numerator / totalBigRatio;
      const mod = numerator % totalBigRatio;
      results.push(share);
      remainders.push({ index: i, mod });
      remainder -= share;
    }

    remainders.sort((a, b) => {
      if (a.mod === b.mod) return a.index - b.index;
      return a.mod > b.mod ? -1 : 1;
    });

    // Distribute remainder minor units one by one to largest remainder buckets
    for (let i = 0; i < Number(remainder); i++) {
      const targetIndex = remainders[i % remainders.length]!.index;
      results[targetIndex] = (results[targetIndex] ?? 0n) + 1n;
    }

    const moneys = results.map((val) => new Money({ amount: val, currency: this.currency }));
    return Result.ok(moneys);
  }

  public isZero(): boolean {
    return this.amount === 0n;
  }

  public isPositive(): boolean {
    return this.amount > 0n;
  }

  public isNegative(): boolean {
    return this.amount < 0n;
  }

  public greaterThan(other: Money): boolean {
    this.assertSameCurrency(other);
    return this.amount > other.amount;
  }

  public lessThan(other: Money): boolean {
    this.assertSameCurrency(other);
    return this.amount < other.amount;
  }

  public override equals(other?: Money): boolean {
    if (!other) return false;
    return this.currency.equals(other.currency) && this.amount === other.amount;
  }

  public toDecimalString(): string {
    const decimals = this.currency.decimals;
    if (decimals === 0) {
      return this.amount.toString();
    }

    const isNegative = this.amount < 0n;
    const absAmount = isNegative ? -this.amount : this.amount;
    const divisor = 10n ** BigInt(decimals);

    const intPart = absAmount / divisor;
    const fracPart = absAmount % divisor;

    const fracPadded = fracPart.toString().padStart(decimals, '0');
    return `${isNegative ? '-' : ''}${intPart}.${fracPadded}`;
  }

  private assertSameCurrency(other: Money): void {
    if (!this.currency.equals(other.currency)) {
      throw new Error(`Currency mismatch: ${this.currency.code} vs ${other.currency.code}`);
    }
  }
}
