import type { IDirectDebitMandateCreationData, ISessionAccount } from '@integration-components/types';

export const CAPITAL_SESSION_ACCOUNTS: ISessionAccount[] = [
    {
        accountKey: 'BalanceAccountHolder.AH32272223222B59K6ZKBBFNQ',
        accountType: 'BalanceAccountHolder',
    },
];

export const DIRECT_DEBIT_MANDATE_SIGNATORIES: IDirectDebitMandateCreationData['signatoryDetails'] = [
    {
        legalEntityReference: 'LE322JV223222D5GG42KN6869',
        name: 'Jane Doe',
    },
    {
        legalEntityReference: 'LE322KH223222F5GXZFNM3BGP',
        name: 'John Smith',
    },
];

export const DIRECT_DEBIT_MANDATE_DATA_MULTI_EU: IDirectDebitMandateCreationData = {
    advanceNoticeDays: 30,
    borrowerLegalName: 'Acme Coffee B.V.',
    signatoryDetails: DIRECT_DEBIT_MANDATE_SIGNATORIES,
    transferInstrumentDetails: [
        {
            id: 'SE322KH223222F5GXZFNM3BGP',
            accountIdentifier: 'NL**INGB******8101',
        },
        {
            id: 'SE322KT223222F5GXZFNM4C6K',
            accountIdentifier: 'DE**DEUT**********1234',
        },
    ],
};

export const DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU: IDirectDebitMandateCreationData = {
    advanceNoticeDays: 30,
    borrowerLegalName: 'Acme Coffee B.V.',
    signatoryDetails: DIRECT_DEBIT_MANDATE_SIGNATORIES,
    transferInstrumentDetails: [
        {
            id: 'SE322KH223222F5GXZFNM3BGP',
            accountIdentifier: 'NL**INGB******8101',
        },
    ],
};

export const DIRECT_DEBIT_MANDATE_DATA_MULTI_US: IDirectDebitMandateCreationData = {
    advanceNoticeDays: 30,
    borrowerLegalName: 'Acme Coffee Inc.',
    signatoryDetails: DIRECT_DEBIT_MANDATE_SIGNATORIES,
    transferInstrumentDetails: [
        {
            id: 'SE322LJ223222F5GXZFNM5D7M',
            accountIdentifier: '*****9876',
        },
        {
            id: 'SE322NL223222F5GXZFNM7F9P',
            accountIdentifier: '*****1234',
        },
    ],
};

export const DIRECT_DEBIT_MANDATE_DATA_SINGLE_GB: IDirectDebitMandateCreationData = {
    advanceNoticeDays: 30,
    borrowerLegalName: 'Acme Coffee Ltd',
    signatoryDetails: DIRECT_DEBIT_MANDATE_SIGNATORIES,
    transferInstrumentDetails: [
        {
            id: 'SE322KT223222F5GXZFNM4C6K',
            accountIdentifier: '****9876',
        },
    ],
};
