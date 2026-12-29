import { describe, expect, test } from 'vitest';
import type { IMissingAction, ISessionAccount } from '@integration-components/types';
import {
    getDirectDebitAccountIdentifierLabelKey,
    getDirectDebitProviderInfoKey,
    getNextActionAfterCompletion,
    getSessionAccountKey,
    getSignatoryDisplayLabel,
    getTransferInstrumentDisplayLabel,
} from './directDebitMandate';

describe('getSessionAccountKey', () => {
    test('prefers BalanceAccountHolder over BalanceAccount', () => {
        const accounts: ISessionAccount[] = [
            { accountKey: 'BalanceAccount.BA1', accountType: 'BalanceAccount' },
            { accountKey: 'BalanceAccountHolder.AH1', accountType: 'BalanceAccountHolder' },
        ];
        expect(getSessionAccountKey(accounts)).toBe('BalanceAccountHolder.AH1');
    });

    test('falls back to BalanceAccount when no BalanceAccountHolder is present', () => {
        const accounts: ISessionAccount[] = [{ accountKey: 'BalanceAccount.BA1', accountType: 'BalanceAccount' }];
        expect(getSessionAccountKey(accounts)).toBe('BalanceAccount.BA1');
    });

    test('returns undefined when accounts list is empty', () => {
        expect(getSessionAccountKey([])).toBeUndefined();
    });
});

describe('getDirectDebitAccountIdentifierLabelKey', () => {
    test('returns IBAN label key for EU region', () => {
        expect(getDirectDebitAccountIdentifierLabelKey('EU')).toBe('capital.overview.repayment.accountFields.iban');
    });

    test('returns Account number label key for US, GB, and undefined regions', () => {
        expect(getDirectDebitAccountIdentifierLabelKey('US')).toBe('capital.overview.repayment.accountFields.accountNumber');
        expect(getDirectDebitAccountIdentifierLabelKey('GB')).toBe('capital.overview.repayment.accountFields.accountNumber');
        expect(getDirectDebitAccountIdentifierLabelKey(undefined)).toBe('capital.overview.repayment.accountFields.accountNumber');
    });
});

describe('getDirectDebitProviderInfoKey', () => {
    test('returns region-specific provider info keys for EU, GB, and US', () => {
        expect(getDirectDebitProviderInfoKey('EU')).toBe('capital.overview.directDebitMandate.providerInfo.eu');
        expect(getDirectDebitProviderInfoKey('GB')).toBe('capital.overview.directDebitMandate.providerInfo.gb');
        expect(getDirectDebitProviderInfoKey('US')).toBe('capital.overview.directDebitMandate.providerInfo.us');
    });

    test('returns undefined for unsupported or missing region', () => {
        expect(getDirectDebitProviderInfoKey('AU')).toBeUndefined();
        expect(getDirectDebitProviderInfoKey(undefined)).toBeUndefined();
    });
});

describe('display labels', () => {
    test('uses accountIdentifier when available and falls back to id', () => {
        expect(getTransferInstrumentDisplayLabel({ id: 'SE123', accountIdentifier: 'NL**INGB******8101' })).toBe('NL**INGB******8101');
        expect(getTransferInstrumentDisplayLabel({ id: 'SE123' })).toBe('SE123');
    });

    test('uses signatory name when available and falls back to legalEntityReference', () => {
        expect(getSignatoryDisplayLabel({ legalEntityReference: 'LE123', name: 'Jane Doe' })).toBe('Jane Doe');
        expect(getSignatoryDisplayLabel({ legalEntityReference: 'LE123' })).toBe('LE123');
    });
});

describe('getNextActionAfterCompletion', () => {
    const actionsWithMandate: IMissingAction[] = [{ type: 'signToS' }, { type: 'signMandate' }];

    test('returns signMandate after signToS completes when signMandate is pending', () => {
        expect(getNextActionAfterCompletion('signToS', actionsWithMandate, ['signToS'])).toBe('signMandate');
    });

    test('returns undefined when signMandate is already completed or not present', () => {
        expect(getNextActionAfterCompletion('signToS', actionsWithMandate, ['signToS', 'signMandate'])).toBeUndefined();
        expect(getNextActionAfterCompletion('signToS', [{ type: 'signToS' }], ['signToS'])).toBeUndefined();
    });

    test('returns undefined when another action completes', () => {
        expect(getNextActionAfterCompletion('AnaCredit', [...actionsWithMandate, { type: 'AnaCredit' }], ['AnaCredit'])).toBeUndefined();
        expect(getNextActionAfterCompletion('signMandate', actionsWithMandate, ['signMandate'])).toBeUndefined();
    });
});
