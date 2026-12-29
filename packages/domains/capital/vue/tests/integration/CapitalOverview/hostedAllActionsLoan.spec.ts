import { test, expect } from '@integration-components/testing/fixtures/eventDispatcher/events';
import { expectAnalyticsEvents, goToStory } from '@integration-components/testing/playwright/utils';
import {
    finishDirectDebitMandateAnalyticsEventProperties,
    openDirectDebitMandateAnalyticsEventProperties,
    sharedGrantItemAnalyticsEventProperties,
} from '../../../../fixtures/CapitalOverview/constants/analytics';
import { completeDirectDebitMandate } from '../../../../fixtures/CapitalOverview/helpers/testActions';
import { sharedCapitalOverviewAnalyticsEventProperties } from '../../../../domain/src/CapitalOverview/constants';

const STORY_ID = 'mocked-capital-capital-overview--hosted-all-actions-loan';

test.describe('Hosted all actions (with Direct Debit mandate) - Loan', () => {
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

    test('should render all three hosted actions and complete Direct Debit inline without reopening', async ({ page, analyticsEvents }) => {
        await Promise.all([
            expect(page.getByRole('button', { name: 'Submit information', exact: true })).toBeVisible(),
            expect(page.getByRole('button', { name: 'Set up Direct Debit', exact: true })).toBeVisible(),
            expect(page.getByRole('button', { name: 'Sign terms of service', exact: true })).toBeVisible(),
        ]);

        await page.getByRole('button', { name: 'Set up Direct Debit', exact: true }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('Set up your Direct Debit')).toBeVisible();

        await completeDirectDebitMandate(page);

        const completedButton = page.getByRole('button', { name: 'Direct Debit set up', exact: true });
        await Promise.all([expect(dialog).toBeHidden(), expect(completedButton).toBeVisible()]);

        await completedButton.click();
        await expect(dialog).toHaveCount(0);

        await expectAnalyticsEvents(analyticsEvents, [
            ['Clicked button', { ...openDirectDebitMandateAnalyticsEventProperties, contractType: 'Loan' }],
            ['Clicked button', { ...finishDirectDebitMandateAnalyticsEventProperties, contractType: 'Loan' }],
        ]);
    });

    test('should redirect to terms of service page when signing button is clicked', async ({ page, analyticsEvents }) => {
        const analyticsEventProperties = { ...sharedGrantItemAnalyticsEventProperties, label: 'Open ToS', contractType: 'Loan' };
        const redirectionURL = 'https://www.adyen.com/';

        await page.getByRole('button', { name: 'Sign terms of service', exact: true }).click();
        await page.waitForURL(redirectionURL, { waitUntil: 'domcontentloaded' });
        expect(page.url()).toBe(redirectionURL);

        await expectAnalyticsEvents(analyticsEvents, [['Clicked link', analyticsEventProperties]]);
    });
});
