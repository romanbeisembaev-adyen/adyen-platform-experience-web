import { test, expect } from '@integration-components/testing/fixtures/eventDispatcher/events';
import { expectAnalyticsEvents, goToStory } from '@integration-components/testing/playwright/utils';
import {
    dismissDirectDebitMandateAnalyticsEventProperties,
    finishDirectDebitMandateAnalyticsEventProperties,
    finishTosAnalyticsEventProperties,
    openDirectDebitMandateAnalyticsEventProperties,
    openTosAnalyticsEventProperties,
    signTosAnalyticsEventProperties,
} from '../../../../fixtures/CapitalOverview/constants/analytics';
import { completeDirectDebitMandate, finishTos } from '../../../../fixtures/CapitalOverview/helpers/testActions';
import { sharedCapitalOverviewAnalyticsEventProperties } from '../../../../domain/src/CapitalOverview/constants';

const STORY_ID = 'mocked-capital-capital-overview--actions-with-mandate-loan';

test.describe('Actions with Direct Debit mandate - Loan (EU)', () => {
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

    test('should render pending loan with Direct Debit and ToS actions', async ({ page }) => {
        await Promise.all([
            expect(page.getByText('Requested funds')).toBeVisible(),
            expect(page.getByText('€20,000.00')).toBeVisible(),
            expect(page.getByText('Action needed')).toBeVisible(),
            expect(
                page.getByText(
                    "You're almost ready. To process your funds, we just need your input. Please complete these actions by February 15, 2025."
                )
            ).toBeVisible(),
            expect(page.getByRole('button', { name: 'Set up Direct Debit', exact: true })).toBeVisible(),
            expect(page.getByRole('button', { name: 'Sign terms of service', exact: true })).toBeVisible(),
        ]);
    });

    test('should dismiss Direct Debit mandate modal when Back is clicked', async ({ page, analyticsEvents }) => {
        await page.getByRole('button', { name: 'Set up Direct Debit', exact: true }).click();

        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('Set up your Direct Debit')).toBeVisible();

        await dialog.getByRole('button', { name: 'Back', exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(page.getByRole('button', { name: 'Set up Direct Debit', exact: true })).toBeVisible();

        await expectAnalyticsEvents(analyticsEvents, [
            ['Clicked button', { ...openDirectDebitMandateAnalyticsEventProperties, contractType: 'Loan' }],
            ['Clicked button', { ...dismissDirectDebitMandateAnalyticsEventProperties, contractType: 'Loan' }],
        ]);
    });

    test('should allow switching bank accounts and submitting Direct Debit mandate', async ({ page, analyticsEvents }) => {
        await page.getByRole('button', { name: 'Set up Direct Debit', exact: true }).click();

        const dialog = page.getByRole('dialog');
        await Promise.all([
            expect(dialog.getByText('Loans are issued by Adyen N.V.')).toBeVisible(),
            expect(dialog.getByText('IBAN', { exact: true })).toBeVisible(),
            expect(dialog.getByText('NL**INGB******8101').first()).toBeVisible(),
            expect(dialog.getByText(/Acme Coffee B\.V\./)).toBeVisible(),
            expect(dialog.getByRole('button', { name: 'Submit', exact: true })).toBeDisabled(),
        ]);

        await completeDirectDebitMandate(page, {
            accountIdentifier: 'DE**DEUT**********1234',
            signerName: 'Jane Doe',
        });

        await expect(dialog).toBeHidden();
        await expect(page.getByRole('button', { name: 'Direct Debit set up', exact: true })).toBeVisible();

        await expectAnalyticsEvents(analyticsEvents, [
            ['Clicked button', { ...openDirectDebitMandateAnalyticsEventProperties, contractType: 'Loan' }],
            ['Clicked button', { ...finishDirectDebitMandateAnalyticsEventProperties, contractType: 'Loan' }],
        ]);
    });

    test('should chain into Direct Debit mandate after signing ToS and complete all actions', async ({ page, analyticsEvents }) => {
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

        await expectAnalyticsEvents(analyticsEvents, [
            ['Clicked button', { ...openTosAnalyticsEventProperties, contractType: 'Loan' }],
            ['Clicked button', { ...signTosAnalyticsEventProperties, contractType: 'Loan' }],
            ['Clicked button', { ...finishTosAnalyticsEventProperties, contractType: 'Loan' }],
            ['Clicked button', { ...finishDirectDebitMandateAnalyticsEventProperties, contractType: 'Loan' }],
        ]);
    });
});
