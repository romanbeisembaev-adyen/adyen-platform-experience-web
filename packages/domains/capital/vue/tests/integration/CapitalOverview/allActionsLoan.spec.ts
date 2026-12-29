import { test, expect } from '@integration-components/testing/fixtures/eventDispatcher/events';
import { expectAnalyticsEvents, goToStory } from '@integration-components/testing/playwright/utils';
import { completeDirectDebitMandate, finishAnaCreditInformation, finishTos } from '../../../../fixtures/CapitalOverview/helpers/testActions';
import { sharedCapitalOverviewAnalyticsEventProperties } from '../../../../domain/src/CapitalOverview/constants';

const STORY_ID = 'mocked-capital-capital-overview--all-actions-loan';

test.describe('All actions (with Direct Debit mandate) - Loan', () => {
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

    test('should render all three actions', async ({ page }) => {
        await Promise.all([
            expect(page.getByRole('button', { name: 'Submit information', exact: true })).toBeVisible(),
            expect(page.getByRole('button', { name: 'Set up Direct Debit', exact: true })).toBeVisible(),
            expect(page.getByRole('button', { name: 'Sign terms of service', exact: true })).toBeVisible(),
        ]);
    });

    test('should complete all three actions including chained Direct Debit mandate', async ({ page }) => {
        await finishAnaCreditInformation(page);
        await expect(page.getByRole('button', { name: 'Information submitted', exact: true })).toBeVisible();

        await finishTos(page);

        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('Set up your Direct Debit')).toBeVisible();

        await completeDirectDebitMandate(page);

        await Promise.all([
            expect(dialog).toBeHidden(),
            expect(page.getByText('Pending')).toBeVisible(),
            expect(
                page.getByText('We received your information and we’re working on your request. Check back soon for the next steps.')
            ).toBeVisible(),
        ]);
    });
});
