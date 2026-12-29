import { test, expect } from '@integration-components/testing/fixtures/eventDispatcher/events';
import { expectAnalyticsEvents, goToStory } from '@integration-components/testing/playwright/utils';
import {
    finishDirectDebitMandateAnalyticsEventProperties,
    openDirectDebitMandateAnalyticsEventProperties,
} from '../../../../fixtures/CapitalOverview/constants/analytics';
import { completeDirectDebitMandate } from '../../../../fixtures/CapitalOverview/helpers/testActions';
import { sharedCapitalOverviewAnalyticsEventProperties } from '../../../../domain/src/CapitalOverview/constants';

const STORY_ID = 'mocked-capital-capital-overview--actions-with-mandate-us-loan';

test.describe('Actions with Direct Debit mandate - Loan (US)', () => {
    test.beforeEach(async ({ page, analyticsEvents }) => {
        await goToStory(page, { id: STORY_ID });
        await expectAnalyticsEvents(analyticsEvents, [
            [
                'Landed on page',
                {
                    ...sharedCapitalOverviewAnalyticsEventProperties,
                    hasGrants: true,
                    hasOffer: false,
                    isEarlyRenewal: false,
                    offerContractType: null,
                },
            ],
        ]);
    });

    test('should show US provider info and Account number label and submit mandate', async ({ page, analyticsEvents }) => {
        await page.getByRole('button', { name: 'Set up Direct Debit', exact: true }).click();

        const dialog = page.getByRole('dialog');
        await Promise.all([
            expect(dialog.getByText('Set up your Direct Debit')).toBeVisible(),
            expect(dialog.getByText('Loans are issued by Adyen N.V. San Francisco Branch.')).toBeVisible(),
            expect(dialog.getByText('Account number', { exact: true })).toBeVisible(),
            expect(dialog.getByText('IBAN', { exact: true })).toHaveCount(0),
            expect(dialog.getByText('*****9876').first()).toBeVisible(),
            expect(dialog.getByText(/Acme Coffee Inc\./)).toBeVisible(),
        ]);

        await completeDirectDebitMandate(page, {
            accountIdentifier: '*****1234',
            signerName: 'John Smith',
        });

        await Promise.all([
            expect(dialog).toBeHidden(),
            expect(page.getByRole('button', { name: 'Direct Debit set up', exact: true })).toBeVisible(),
        ]);

        await expectAnalyticsEvents(analyticsEvents, [
            ['Clicked button', { ...openDirectDebitMandateAnalyticsEventProperties, contractType: 'Loan' }],
            ['Clicked button', { ...finishDirectDebitMandateAnalyticsEventProperties, contractType: 'Loan' }],
        ]);
    });
});
