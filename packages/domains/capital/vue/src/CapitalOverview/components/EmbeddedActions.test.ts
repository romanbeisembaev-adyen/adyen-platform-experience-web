/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp, h, nextTick, type App } from 'vue';
import { useConfigContext, useCoreContext, useEventDispatcherContext } from '@integration-components/core/vue';
import type { IMissingAction } from '@integration-components/types';
import EmbeddedActions from './EmbeddedActions.vue';

const { addEvent } = vi.hoisted(() => ({ addEvent: vi.fn() }));
const mandateModalCallbacks: { close?: () => void; complete?: () => void } = {};

vi.mock('@adyen/kyc-components/terms-of-service-management', () => ({}));
vi.mock('@adyen/kyc-components/business-financing', () => ({}));

vi.mock('@adyen/bento-vue3', async () => {
    const { defineComponent, h } = await import('vue');

    return {
        BentoAlert: defineComponent({
            props: { type: { type: String, default: '' } },
            setup(props, { slots }) {
                return () =>
                    h('div', { 'data-testid': 'bento-alert', 'data-type': props.type }, [
                        slots.default?.(),
                        slots.actions ? h('div', { 'data-testid': 'bento-alert-actions' }, slots.actions()) : null,
                    ]);
            },
        }),
        BentoButton: defineComponent({
            props: {
                variant: { type: String, default: '' },
            },
            emits: ['click'],
            setup(props, { emit, slots }) {
                return () =>
                    h(
                        'button',
                        {
                            type: 'button',
                            'data-variant': props.variant,
                            'data-completed': String(Boolean(slots.iconLeft)),
                            onClick: () => emit('click'),
                        },
                        slots.default?.()
                    );
            },
        }),
        BentoModal: defineComponent({
            props: { isOpen: Boolean },
            setup(props, { slots }) {
                return () => (props.isOpen ? h('div', { 'data-testid': 'kyc-modal' }, slots.content?.()) : null);
            },
        }),
    };
});

vi.mock('./DirectDebitMandateModal/DirectDebitMandateModal.vue', async () => {
    const { defineComponent, h } = await import('vue');
    return {
        default: defineComponent({
            props: { isOpen: Boolean, grantId: { type: String, default: '' }, region: { type: String, default: '' } },
            emits: ['close', 'complete'],
            setup(props, { emit }) {
                mandateModalCallbacks.close = () => emit('close');
                mandateModalCallbacks.complete = () => emit('complete');
                return () =>
                    props.isOpen
                        ? h('div', { 'data-testid': 'direct-debit-modal', 'data-grant-id': props.grantId, 'data-region': props.region })
                        : null;
            },
        }),
    };
});

vi.mock('@integration-components/core/vue', () => ({
    useConfigContext: vi.fn(),
    useCoreContext: vi.fn(),
    useEventDispatcherContext: vi.fn(),
}));

const findButton = (target: HTMLElement, label: string) =>
    Array.from(target.querySelectorAll('button')).find(btn => btn.textContent?.trim() === label);

describe('EmbeddedActions Direct Debit and 3-action grants', () => {
    let app: App | undefined;

    const renderEmbeddedActions = (missingActions: IMissingAction[]) => {
        const onComplete = vi.fn();
        const target = document.createElement('div');
        app = createApp({
            setup: () => () =>
                h(EmbeddedActions, {
                    contractType: 'Loan',
                    grantId: 'GRANT_123',
                    legalEntityId: 'LE_123',
                    missingActions,
                    region: 'US',
                    onComplete,
                }),
        });
        app.mount(target);
        return { onComplete, target };
    };

    beforeEach(() => {
        vi.clearAllMocks();
        mandateModalCallbacks.close = undefined;
        mandateModalCallbacks.complete = undefined;

        vi.mocked(useCoreContext).mockReturnValue({
            i18n: { get: (key: string) => key, locale: 'en-US' },
            environment: 'test',
        } as unknown as ReturnType<typeof useCoreContext>);

        vi.mocked(useConfigContext).mockReturnValue({
            endpoints: {},
        } as unknown as ReturnType<typeof useConfigContext>);

        vi.mocked(useEventDispatcherContext).mockReturnValue({ addEvent } as unknown as ReturnType<typeof useEventDispatcherContext>);
    });

    afterEach(() => {
        app?.unmount();
        app = undefined;
    });

    test.each<{ name: string; actions: IMissingAction[]; expectedLabels: string[]; expectedVariants: string[] }>([
        {
            name: '1 action',
            actions: [{ type: 'signToS' }],
            expectedLabels: ['capital.overview.grantItem.signTOS.label'],
            expectedVariants: ['primary'],
        },
        {
            name: '2 actions (signToS + signMandate)',
            actions: [{ type: 'signToS' }, { type: 'signMandate' }],
            expectedLabels: ['capital.overview.grantItem.signTOS.label', 'capital.overview.grantItem.setUpDirectDebit.label'],
            expectedVariants: ['primary', 'secondary'],
        },
        {
            name: '3 actions (AnaCredit + signMandate + signToS)',
            actions: [{ type: 'AnaCredit' }, { type: 'signMandate' }, { type: 'signToS' }],
            expectedLabels: [
                'capital.overview.grantItem.submitInformation.label',
                'capital.overview.grantItem.setUpDirectDebit.label',
                'capital.overview.grantItem.signTOS.label',
            ],
            expectedVariants: ['primary', 'secondary', 'secondary'],
        },
    ])('renders action buttons vertically inside the warning alert for $name in order', ({ actions, expectedLabels, expectedVariants }) => {
        const { target } = renderEmbeddedActions(actions);
        const alert = target.querySelector('[data-testid="bento-alert"]');
        const alertActions = alert?.querySelector('[data-testid="bento-alert-actions"]');
        const group = alertActions?.querySelector('[role="group"]');
        const buttons = Array.from(group?.querySelectorAll('button') ?? []);

        expect(alert?.getAttribute('data-type')).toBe('warning');
        expect(group).not.toBeNull();
        expect(buttons.map(btn => btn.textContent?.trim())).toEqual(expectedLabels);
        expect(buttons.map(btn => btn.getAttribute('data-variant'))).toEqual(expectedVariants);
    });

    test('automatically opens DirectDebitMandateModal after signToS completes even when KYC emits close before complete', async () => {
        const { onComplete, target } = renderEmbeddedActions([{ type: 'signToS' }, { type: 'signMandate' }]);

        findButton(target, 'capital.overview.grantItem.signTOS.label')!.click();
        const tosElement = await vi.waitFor(() => {
            const el = target.querySelector('adyen-terms-of-service-management');
            expect(el).not.toBeNull();
            return el!;
        });

        tosElement.dispatchEvent(new Event('close'));
        tosElement.dispatchEvent(new Event('complete'));

        const mandateModal = await vi.waitFor(() => {
            const modal = target.querySelector('[data-testid="direct-debit-modal"]');
            expect(modal).not.toBeNull();
            return modal!;
        });

        expect(mandateModal.getAttribute('data-grant-id')).toBe('GRANT_123');
        expect(mandateModal.getAttribute('data-region')).toBe('US');
        expect(onComplete).not.toHaveBeenCalled();

        mandateModalCallbacks.complete?.();

        await vi.waitFor(() => {
            expect(target.querySelector('[data-testid="direct-debit-modal"]')).toBeNull();
            expect(onComplete).toHaveBeenCalledOnce();
        });
    });

    test('completes all 3 actions (AnaCredit + signMandate + signToS), prevents reopening completed mandate, and emits complete only when all 3 finish', async () => {
        const { onComplete, target } = renderEmbeddedActions([{ type: 'AnaCredit' }, { type: 'signMandate' }, { type: 'signToS' }]);

        // Start with signToS -> chains into signMandate while AnaCredit remains pending
        findButton(target, 'capital.overview.grantItem.signTOS.label')!.click();
        const tosElement = await vi.waitFor(() => {
            const el = target.querySelector('adyen-terms-of-service-management');
            expect(el).not.toBeNull();
            return el!;
        });
        tosElement.dispatchEvent(new Event('close'));
        tosElement.dispatchEvent(new Event('complete'));

        await vi.waitFor(() => expect(target.querySelector('[data-testid="direct-debit-modal"]')).not.toBeNull());
        mandateModalCallbacks.complete?.();
        await vi.waitFor(() => expect(target.querySelector('[data-testid="direct-debit-modal"]')).toBeNull());
        expect(onComplete).not.toHaveBeenCalled();

        // Completed mandate button shows success label with checkmark and does not reopen modal on click
        const completedMandateButton = findButton(target, 'capital.overview.grantItem.setUpDirectDebit.success')!;
        expect(completedMandateButton).toBeDefined();
        expect(completedMandateButton.getAttribute('data-completed')).toBe('true');
        completedMandateButton.click();
        await nextTick();
        expect(target.querySelector('[data-testid="direct-debit-modal"]')).toBeNull();

        // AnaCredit is still primary; completing it finishes all 3 actions
        const anaCreditButton = findButton(target, 'capital.overview.grantItem.submitInformation.label')!;
        expect(anaCreditButton.getAttribute('data-variant')).toBe('primary');
        anaCreditButton.click();

        const anaCreditElement = await vi.waitFor(() => {
            const el = target.querySelector('adyen-business-financing');
            expect(el).not.toBeNull();
            return el!;
        });
        anaCreditElement.dispatchEvent(new Event('close'));
        anaCreditElement.dispatchEvent(new Event('complete'));

        await vi.waitFor(() => {
            expect(onComplete).toHaveBeenCalledOnce();
            expect(target.querySelector('[data-testid="bento-alert"]')?.getAttribute('data-type')).toBe('highlight');
        });
        expect(target.querySelector('[data-testid="bento-alert-actions"]')).toBeNull();
        expect(target.querySelectorAll('button')).toHaveLength(0);
    });

    test('allows reopening DirectDebitMandateModal from action button if dismissed after ToS', async () => {
        const { onComplete, target } = renderEmbeddedActions([{ type: 'signToS' }, { type: 'signMandate' }]);

        findButton(target, 'capital.overview.grantItem.signTOS.label')!.click();
        const tosElement = await vi.waitFor(() => {
            const el = target.querySelector('adyen-terms-of-service-management');
            expect(el).not.toBeNull();
            return el!;
        });
        tosElement.dispatchEvent(new Event('close'));
        tosElement.dispatchEvent(new Event('complete'));

        await vi.waitFor(() => expect(target.querySelector('[data-testid="direct-debit-modal"]')).not.toBeNull());

        mandateModalCallbacks.close?.();
        await vi.waitFor(() => expect(target.querySelector('[data-testid="direct-debit-modal"]')).toBeNull());
        expect(onComplete).not.toHaveBeenCalled();

        const mandateButton = findButton(target, 'capital.overview.grantItem.setUpDirectDebit.label')!;
        expect(mandateButton.getAttribute('data-variant')).toBe('primary');

        mandateButton.click();
        await vi.waitFor(() => expect(target.querySelector('[data-testid="direct-debit-modal"]')).not.toBeNull());
    });
});
