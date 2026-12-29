import { test, expect } from '@integration-components/testing/fixtures/eventDispatcher/events';
import { expectAnalyticsEvents, goToStory } from '@integration-components/testing/playwright/utils';
import {
    finishDirectDebitMandateAnalyticsEventProperties,
    openDirectDebitMandateAnalyticsEventProperties,
} from '../../../../fixtures/CapitalOverview/constants/analytics';
import { completeDirectDebitMandate } from '../../../../fixtures/CapitalOverview/helpers/testActions';
import { sharedCapitalOverviewAnalyticsEventProperties } from '../../../../domain/src/CapitalOverview/constants';

const STORY_ID = 'mocked-capital-capital-overview--single-mandate-action-loan';

test.describe('Single Direct Debit mandate action - Loan', () => {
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

    test('should render single-account Direct Debit modal and complete the action', async ({ page, analyticsEvents }) => {
        await Promise.all([
            expect(
                page.getByText(
                    "You're almost ready. To process your funds, we just need your input. Please complete this action by February 15, 2025."
                )
            ).toBeVisible(),
            expect(page.getByRole('button', { name: 'Set up Direct Debit', exact: true })).toBeVisible(),
        ]);

        await page.getByRole('button', { name: 'Set up Direct Debit', exact: true }).click();

        const dialog = page.getByRole('dialog');
        await Promise.all([
            expect(dialog.getByText('Business bank account for direct debit')).toBeVisible(),
            expect(dialog.getByText('Business bank account details')).toBeVisible(),
            expect(dialog.getByRole('combobox', { name: 'Bank account for direct debit' })).toHaveCount(0),
            expect(dialog.getByText('NL**INGB******8101').first()).toBeVisible(),
        ]);

        await completeDirectDebitMandate(page, { signerName: 'Jane Doe' });

        await Promise.all([
            expect(dialog).toBeHidden(),
            expect(page.getByText('Pending')).toBeVisible(),
            expect(
                page.getByText('We received your information and we’re working on your request. Check back soon for the next steps.')
            ).toBeVisible(),
        ]);

        await expectAnalyticsEvents(analyticsEvents, [
            ['Clicked button', { ...openDirectDebitMandateAnalyticsEventProperties, contractType: 'Loan' }],
            ['Clicked button', { ...finishDirectDebitMandateAnalyticsEventProperties, contractType: 'Loan' }],
        ]);
    });
});
