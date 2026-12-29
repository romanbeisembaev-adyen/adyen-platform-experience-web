/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp, h, nextTick, type App } from 'vue';
import { useCoreContext, useEventDispatcherContext } from '@integration-components/core/vue';
import type { IMissingAction } from '@integration-components/types';
import HostedActions from './HostedActions.vue';

const { addEvent, handleActionClick } = vi.hoisted(() => ({
    addEvent: vi.fn(),
    handleActionClick: vi.fn(),
}));
const mandateModalCallbacks: { close?: () => void; complete?: () => void } = {};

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
            props: { disabled: Boolean, variant: { type: String, default: '' } },
            emits: ['click'],
            setup(props, { emit, slots }) {
                return () =>
                    h(
                        'button',
                        {
                            type: 'button',
                            disabled: props.disabled,
                            'data-variant': props.variant,
                            'data-completed': String(Boolean(slots.iconLeft)),
                            onClick: () => emit('click'),
                        },
                        slots.default?.()
                    );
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
                return () => (props.isOpen ? h('div', { 'data-testid': 'direct-debit-modal' }) : null);
            },
        }),
    };
});

vi.mock('../composables/useHostedAction', () => ({
    useHostedAction: () => ({
        error: undefined,
        handleActionClick,
        loadingAction: undefined,
    }),
}));

vi.mock('@integration-components/core/vue', () => ({
    useCoreContext: vi.fn(),
    useEventDispatcherContext: vi.fn(),
}));

const ALL_THREE_ACTIONS: IMissingAction[] = [{ type: 'AnaCredit' }, { type: 'signMandate' }, { type: 'signToS' }];

const findButton = (target: HTMLElement, label: string) =>
    Array.from(target.querySelectorAll('button')).find(btn => btn.textContent?.trim() === label);

describe('HostedActions', () => {
    let app: App | undefined;

    const renderHostedActions = (missingActions: IMissingAction[]) => {
        const onComplete = vi.fn();
        const target = document.createElement('div');
        app = createApp({
            setup: () => () =>
                h(HostedActions, {
                    contractType: 'Loan',
                    grantId: 'GRANT_123',
                    missingActions,
                    region: 'EU',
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
            refreshComponent: vi.fn(),
        } as unknown as ReturnType<typeof useCoreContext>);

        vi.mocked(useEventDispatcherContext).mockReturnValue({ addEvent } as unknown as ReturnType<typeof useEventDispatcherContext>);
    });

    afterEach(() => {
        app?.unmount();
        app = undefined;
    });

    test('renders all 3 actions as tertiary buttons in order', () => {
        const { target } = renderHostedActions(ALL_THREE_ACTIONS);
        const alertActions = target.querySelector('[data-testid="bento-alert-actions"]');
        const buttons = Array.from(alertActions?.querySelectorAll('button') ?? []);

        expect(buttons.map(btn => btn.textContent?.trim())).toEqual([
            'capital.overview.grantItem.submitInformation.label',
            'capital.overview.grantItem.setUpDirectDebit.label',
            'capital.overview.grantItem.signTOS.label',
        ]);
        expect(buttons.every(btn => btn.getAttribute('data-variant') === 'tertiary')).toBe(true);
    });

    test('opens DirectDebitMandateModal inline without calling hosted redirect when signMandate is clicked', async () => {
        const { target } = renderHostedActions(ALL_THREE_ACTIONS);

        findButton(target, 'capital.overview.grantItem.setUpDirectDebit.label')!.click();
        await nextTick();

        expect(target.querySelector('[data-testid="direct-debit-modal"]')).not.toBeNull();
        expect(handleActionClick).not.toHaveBeenCalled();
        expect(addEvent).toHaveBeenCalledWith(
            'Clicked button',
            expect.objectContaining({
                subCategory: 'Grant item',
                label: 'Open Direct Debit mandate',
                contractType: 'Loan',
            })
        );
    });

    test('marks signMandate completed without reopening when other hosted actions remain', async () => {
        const { onComplete, target } = renderHostedActions(ALL_THREE_ACTIONS);

        findButton(target, 'capital.overview.grantItem.setUpDirectDebit.label')!.click();
        await nextTick();

        mandateModalCallbacks.complete?.();
        await nextTick();

        expect(target.querySelector('[data-testid="direct-debit-modal"]')).toBeNull();
        expect(onComplete).not.toHaveBeenCalled();

        const completedBtn = findButton(target, 'capital.overview.grantItem.setUpDirectDebit.success')!;
        expect(completedBtn).toBeDefined();
        expect(completedBtn.getAttribute('data-completed')).toBe('true');

        completedBtn.click();
        await nextTick();
        expect(target.querySelector('[data-testid="direct-debit-modal"]')).toBeNull();
    });

    test('emits complete and switches alert to highlight when signMandate is the only action', async () => {
        const { onComplete, target } = renderHostedActions([{ type: 'signMandate' }]);

        findButton(target, 'capital.overview.grantItem.setUpDirectDebit.label')!.click();
        await nextTick();

        mandateModalCallbacks.complete?.();

        await vi.waitFor(() => {
            expect(onComplete).toHaveBeenCalledOnce();
            expect(target.querySelector('[data-testid="bento-alert"]')?.getAttribute('data-type')).toBe('highlight');
        });
    });

    test.each([
        ['AnaCredit', 'capital.overview.grantItem.submitInformation.label'],
        ['signToS', 'capital.overview.grantItem.signTOS.label'],
    ])('delegates %s click to hosted redirect', (actionType, label) => {
        const { target } = renderHostedActions(ALL_THREE_ACTIONS);

        findButton(target, label)!.click();

        expect(handleActionClick).toHaveBeenCalledExactlyOnceWith(actionType);
    });
});
