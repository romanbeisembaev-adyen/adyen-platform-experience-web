import type {
    IDirectDebitMandateSignatory,
    IDirectDebitMandateTransferInstrument,
    IMissingAction,
    IMissingActionType,
    ISessionAccount,
} from '@integration-components/types';
import type { CapitalTranslationKey } from '../../shared';

export const getSessionAccountKey = (accounts: readonly ISessionAccount[]): string | undefined => {
    const byType = (accountType: ISessionAccount['accountType']) => accounts.find(account => account.accountType === accountType);
    return (byType('BalanceAccountHolder') ?? byType('BalanceAccount'))?.accountKey;
};

export const getDirectDebitAccountIdentifierLabelKey = (region?: string): CapitalTranslationKey =>
    region === 'EU' ? 'capital.overview.repayment.accountFields.iban' : 'capital.overview.repayment.accountFields.accountNumber';

const PROVIDER_INFO_KEYS: Partial<Record<string, CapitalTranslationKey>> = {
    EU: 'capital.overview.directDebitMandate.providerInfo.eu',
    GB: 'capital.overview.directDebitMandate.providerInfo.gb',
    US: 'capital.overview.directDebitMandate.providerInfo.us',
};

export const getDirectDebitProviderInfoKey = (region?: string): CapitalTranslationKey | undefined =>
    region ? PROVIDER_INFO_KEYS[region] : undefined;

export const getTransferInstrumentDisplayLabel = (instrument: IDirectDebitMandateTransferInstrument): string =>
    instrument.accountIdentifier || instrument.id;

export const getSignatoryDisplayLabel = (signatory: IDirectDebitMandateSignatory): string => signatory.name || signatory.legalEntityReference;

export const getNextActionAfterCompletion = (
    completedAction: IMissingActionType,
    missingActions: readonly IMissingAction[],
    completedActions: readonly IMissingActionType[]
): IMissingActionType | undefined => {
    if (completedAction !== 'signToS') return undefined;

    const hasPendingMandate = missingActions.some(action => action.type === 'signMandate') && !completedActions.includes('signMandate');
    return hasPendingMandate ? 'signMandate' : undefined;
};
