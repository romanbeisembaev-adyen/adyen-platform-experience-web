/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp, h, nextTick, ref, type App } from 'vue';
import { useConfigContext, useCoreContext } from '@integration-components/core/vue';
import {
    CAPITAL_SESSION_ACCOUNTS,
    DIRECT_DEBIT_MANDATE_DATA_MULTI_EU,
    DIRECT_DEBIT_MANDATE_DATA_MULTI_US,
    DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU,
} from '../../../../../mocks/mock-data';
import DirectDebitMandateModal from './DirectDebitMandateModal.vue';

vi.mock('@adyen/bento-vue3', async () => {
    const { defineComponent, h } = await import('vue');

    const slotWrapper = (tag: string, testId?: string) =>
        defineComponent({
            setup(_, { slots }) {
                return () => h(tag, testId ? { 'data-testid': testId } : {}, [slots.default?.(), slots.description?.(), slots.content?.()]);
            },
        });

    return {
        BentoAlert: slotWrapper('div', 'bento-alert'),
        BentoCard: slotWrapper('div', 'bento-card'),
        BentoCheckbox: defineComponent({
            props: { modelValue: Boolean, disabled: Boolean },
            emits: ['update:modelValue'],
            setup(props, { emit, slots }) {
                return () =>
                    h('label', [
                        h('input', {
                            type: 'checkbox',
                            checked: props.modelValue,
                            disabled: props.disabled,
                            onChange: (event: Event) => emit('update:modelValue', (event.target as HTMLInputElement).checked),
                        }),
                        slots.default?.(),
                    ]);
            },
        }),
        BentoDivider: defineComponent({ setup: () => () => h('hr') }),
        BentoDropdown: defineComponent({
            props: {
                label: { type: String, default: '' },
                items: { type: Array, default: () => [] },
                modelValue: { type: String, default: '' },
                placeholder: { type: String, default: '' },
                disabled: Boolean,
                required: Boolean,
            },
            emits: ['update:model-value'],
            setup(props, { emit }) {
                return () =>
                    h(
                        'div',
                        {
                            'data-dropdown-label': props.label,
                            'data-model-value': props.modelValue,
                            'data-required': String(props.required),
                        },
                        [
                            h('span', props.label),
                            h(
                                'select',
                                {
                                    'aria-label': props.label,
                                    disabled: props.disabled,
                                    value: props.modelValue,
                                    onChange: (event: Event) => emit('update:model-value', (event.target as HTMLSelectElement).value),
                                },
                                [
                                    h('option', { value: '' }, props.placeholder),
                                    ...(props.items as Array<{ label: string; value: string }>).map(item =>
                                        h('option', { key: item.value, value: item.value }, item.label)
                                    ),
                                ]
                            ),
                        ]
                    );
            },
        }),
        BentoInfoIcon: defineComponent({
            props: { tooltipText: { type: String, default: '' } },
            setup(props) {
                return () => h('span', { 'data-testid': 'bento-info-icon', 'data-tooltip': props.tooltipText });
            },
        }),
        BentoLink: defineComponent({
            props: { to: { type: String, default: '' } },
            setup(props, { slots }) {
                return () => h('a', { href: props.to, 'data-testid': 'bento-link' }, slots.default?.());
            },
        }),
        BentoLoadingSkeletonShape: defineComponent({ setup: () => () => h('div', { 'data-testid': 'bento-skeleton' }) }),
        BentoModal: defineComponent({
            props: {
                isOpen: Boolean,
                actions: { type: Array, default: () => [] },
            },
            emits: ['close-modal'],
            setup(props, { emit, slots }) {
                let wasOpen = props.isOpen;
                return () => {
                    if (wasOpen && !props.isOpen) {
                        wasOpen = false;
                        // Mirrors BentoModal's real behavior: transitioning isOpen from true to false
                        // plays the hide animation and emits close-modal on animationend.
                        queueMicrotask(() => emit('close-modal'));
                    } else if (props.isOpen) {
                        wasOpen = true;
                    }

                    return props.isOpen
                        ? h('div', { role: 'dialog' }, [
                              h('button', { type: 'button', 'data-testid': 'bento-modal-close', onClick: () => emit('close-modal') }, 'Close'),
                              slots.default?.(),
                              slots.content?.(),
                              h(
                                  'div',
                                  { 'data-testid': 'bento-modal-actions' },
                                  (props.actions as Array<{ title: string; disabled?: boolean; state?: string; event?: () => void }>).map(action =>
                                      h(
                                          'button',
                                          {
                                              key: action.title,
                                              type: 'button',
                                              disabled: action.disabled || action.state === 'loading',
                                              onClick: action.event,
                                          },
                                          action.title
                                      )
                                  )
                              ),
                          ])
                        : null;
                };
            },
        }),
        BentoTypography: slotWrapper('p'),
    };
});

vi.mock('@integration-components/core/vue', () => ({
    useConfigContext: vi.fn(),
    useCoreContext: vi.fn(),
}));

vi.mock('../../../shared/CapitalError.vue', async () => {
    const { defineComponent, h } = await import('vue');
    return {
        default: defineComponent({
            props: { error: { type: Object, default: undefined }, onGoBack: { type: Function, default: undefined } },
            setup(props) {
                return () =>
                    h('div', { 'data-testid': 'capital-error' }, [
                        h('button', { type: 'button', onClick: () => props.onGoBack?.() }, 'capital.common.goBack.label'),
                    ]);
            },
        }),
    };
});

const selectOption = async (target: HTMLElement, label: string, value: string) => {
    const select = target.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`);
    expect(select).not.toBeNull();
    select!.value = value;
    select!.dispatchEvent(new Event('change'));
    await nextTick();
};

const checkAuthorization = async (target: HTMLElement) => {
    const checkbox = target.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(checkbox).not.toBeNull();
    checkbox!.checked = true;
    checkbox!.dispatchEvent(new Event('change'));
    await nextTick();
};

const findButton = (target: HTMLElement, label: string) => Array.from(target.querySelectorAll('button')).find(btn => btn.textContent === label);

describe('DirectDebitMandateModal', () => {
    const getAccounts = vi.fn();
    const getDirectDebitMandateCreationData = vi.fn();
    const addMandate = vi.fn();
    let app: App | undefined;

    const renderModal = (options: { grantId?: string; isOpen?: boolean; region?: string } = {}) => {
        const isOpen = ref(options.isOpen ?? true);
        const onClose = vi.fn();
        const onComplete = vi.fn();
        const target = document.createElement('div');
        app = createApp({
            setup: () => () =>
                h(DirectDebitMandateModal, {
                    grantId: options.grantId ?? 'GRANT_123',
                    isOpen: isOpen.value,
                    region: options.region ?? 'EU',
                    onClose,
                    onComplete,
                }),
        });
        app.mount(target);
        return { isOpen, onClose, onComplete, target };
    };

    beforeEach(() => {
        vi.clearAllMocks();

        getAccounts.mockResolvedValue({ data: CAPITAL_SESSION_ACCOUNTS });
        getDirectDebitMandateCreationData.mockResolvedValue(DIRECT_DEBIT_MANDATE_DATA_MULTI_EU);
        addMandate.mockResolvedValue(null);

        vi.mocked(useCoreContext).mockReturnValue({
            i18n: {
                get: (key: string, opts?: { values?: Record<string, string> }) => {
                    if (!opts?.values) return key;
                    const parts = [key];
                    if (opts.values.advanceNoticeDays !== undefined) {
                        parts.push(`at least ${opts.values.advanceNoticeDays} days`);
                    }
                    if (opts.values.borrowerLegalName !== undefined) {
                        parts.push(`for ${opts.values.borrowerLegalName}`);
                    }
                    if (opts.values.agreement !== undefined) {
                        parts.push(`${opts.values.agreement}.`);
                    }
                    return parts.join(' ');
                },
            },
        } as unknown as ReturnType<typeof useCoreContext>);

        vi.mocked(useConfigContext).mockReturnValue({
            endpoints: {
                getAccounts,
                getDirectDebitMandateCreationData,
                addMandate,
            },
        } as unknown as ReturnType<typeof useConfigContext>);
    });

    afterEach(() => {
        app?.unmount();
        app = undefined;
    });

    test('fetches accounts and mandate creation data with resolved accountKey and grantReference', async () => {
        renderModal({ grantId: 'GRANT_999', region: 'EU' });

        await vi.waitFor(() => {
            expect(getAccounts).toHaveBeenCalledOnce();
            expect(getDirectDebitMandateCreationData).toHaveBeenCalledWith(expect.objectContaining({ signal: expect.any(AbortSignal) }), {
                path: {
                    accountKey: CAPITAL_SESSION_ACCOUNTS[0]!.accountKey,
                    grantReference: 'GRANT_999',
                },
            });
        });
    });

    test('in multi-account mode, pre-selects first account, updates card when switching accounts, and submits selected account and signer', async () => {
        const { onComplete, target } = renderModal({ grantId: 'GRANT_MULTI', region: 'EU' });

        await vi.waitFor(() => expect(target.querySelector('[data-testid="bento-card"]')).not.toBeNull());

        expect(target.querySelector('[data-list-label="capital.overview.repayment.accountFields.iban"]')).not.toBeNull();
        expect(target.textContent).toContain(`at least ${DIRECT_DEBIT_MANDATE_DATA_MULTI_EU.advanceNoticeDays} days`);
        expect(target.textContent).toContain(`for ${DIRECT_DEBIT_MANDATE_DATA_MULTI_EU.borrowerLegalName}`);
        expect(target.querySelector('[data-testid="bento-link"]')?.textContent).toBe('capital.overview.directDebitMandate.agreementName');

        const submitButton = () => findButton(target, 'capital.overview.directDebitMandate.submit.label')!;
        expect(submitButton().disabled).toBe(true);

        const secondAccount = DIRECT_DEBIT_MANDATE_DATA_MULTI_EU.transferInstrumentDetails[1]!;

        await selectOption(target, 'capital.overview.directDebitMandate.accountField.label', secondAccount.id);
        expect(target.querySelector('[data-testid="bento-card"]')?.textContent).toContain(secondAccount.accountIdentifier);
        expect(submitButton().disabled).toBe(true);

        await selectOption(target, 'capital.overview.directDebitMandate.signerField.label', 'LE322JV223222D5GG42KN6869');
        expect(submitButton().disabled).toBe(true);

        await checkAuthorization(target);
        expect(submitButton().disabled).toBe(false);

        submitButton().click();

        await vi.waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
        expect(addMandate).toHaveBeenCalledWith(
            {
                contentType: 'application/json',
                body: {
                    signatoryLegalEntityReference: 'LE322JV223222D5GG42KN6869',
                    transferInstrumentIds: [secondAccount.id],
                },
            },
            {
                path: {
                    accountKey: CAPITAL_SESSION_ACCOUNTS[0]!.accountKey,
                    grantReference: 'GRANT_MULTI',
                },
            }
        );
    });

    test('in single-account mode, auto-selects account, displays info tooltip, and uses single-account copy', async () => {
        getDirectDebitMandateCreationData.mockResolvedValue(DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU);

        const { onComplete, target } = renderModal({ region: 'EU' });

        await vi.waitFor(() => expect(target.querySelector('[data-testid="bento-card"]')).not.toBeNull());

        expect(target.querySelector('select[aria-label="capital.overview.directDebitMandate.accountField.label"]')).toBeNull();
        expect(target.querySelector('[data-testid="bento-info-icon"]')?.getAttribute('data-tooltip')).toBe(
            'capital.overview.directDebitMandate.singleAccount.info'
        );
        expect(target.textContent).toContain(`for ${DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU.borrowerLegalName}`);

        await selectOption(target, 'capital.overview.directDebitMandate.signerField.label', 'LE322JV223222D5GG42KN6869');
        await checkAuthorization(target);

        findButton(target, 'capital.overview.directDebitMandate.submit.label')!.click();

        await vi.waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
        expect(addMandate).toHaveBeenCalledWith(
            expect.objectContaining({
                body: {
                    signatoryLegalEntityReference: 'LE322JV223222D5GG42KN6869',
                    transferInstrumentIds: [DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU.transferInstrumentDetails[0]!.id],
                },
            }),
            expect.anything()
        );
    });

    test('uses Account number label and US provider info for US region', async () => {
        getDirectDebitMandateCreationData.mockResolvedValue(DIRECT_DEBIT_MANDATE_DATA_MULTI_US);

        const { target } = renderModal({ region: 'US' });

        await vi.waitFor(() =>
            expect(target.querySelector('[data-list-label="capital.overview.repayment.accountFields.accountNumber"]')).not.toBeNull()
        );
        expect(target.textContent).toContain('capital.overview.directDebitMandate.providerInfo.us');
    });

    test('renders CapitalError when loading mandate creation data fails', async () => {
        getDirectDebitMandateCreationData.mockRejectedValue(new Error('Network error'));

        const { target } = renderModal();

        await vi.waitFor(() => expect(target.querySelector('[data-testid="capital-error"]')).not.toBeNull());
    });

    test('shows critical alert and keeps modal open when submitting mandate fails', async () => {
        getDirectDebitMandateCreationData.mockResolvedValue(DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU);
        addMandate.mockRejectedValue(new Error('Submit failed'));

        const { onComplete, target } = renderModal();

        await vi.waitFor(() => expect(target.querySelector('[data-testid="bento-card"]')).not.toBeNull());

        await selectOption(target, 'capital.overview.directDebitMandate.signerField.label', 'LE322JV223222D5GG42KN6869');
        await checkAuthorization(target);

        findButton(target, 'capital.overview.directDebitMandate.submit.label')!.click();

        await vi.waitFor(() =>
            expect(target.querySelector('[data-testid="bento-alert"]')?.textContent).toContain('capital.overview.directDebitMandate.errors.submitFailed')
        );
        expect(onComplete).not.toHaveBeenCalled();
    });

    test('shows missing-options warning and disables submission when borrowerLegalName is missing or blank', async () => {
        getDirectDebitMandateCreationData.mockResolvedValue({
            ...DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU,
            borrowerLegalName: '   ',
        });

        const { target } = renderModal({ region: 'EU' });

        await vi.waitFor(() =>
            expect(target.querySelector('[data-testid="bento-alert"]')?.textContent).toContain(
                'capital.overview.directDebitMandate.errors.missingOptions'
            )
        );
        expect(target.querySelector('input[type="checkbox"]')).toBeNull();
        expect(findButton(target, 'capital.overview.directDebitMandate.submit.label')!.disabled).toBe(true);
    });

    test('shows missing-options warning and disables submission when advanceNoticeDays is invalid', async () => {
        getDirectDebitMandateCreationData.mockResolvedValue({
            ...DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU,
            advanceNoticeDays: 0,
        });

        const { target } = renderModal({ region: 'EU' });

        await vi.waitFor(() =>
            expect(target.querySelector('[data-testid="bento-alert"]')?.textContent).toContain(
                'capital.overview.directDebitMandate.errors.missingOptions'
            )
        );
        expect(target.textContent).not.toContain('capital.overview.directDebitMandate.notice');
        expect(findButton(target, 'capital.overview.directDebitMandate.submit.label')!.disabled).toBe(true);
    });

    test('emits close once when Back button is clicked even after BentoModal emits close-modal on hide', async () => {
        const { isOpen, onClose, target } = renderModal();
        onClose.mockImplementation(() => {
            isOpen.value = false;
        });

        await vi.waitFor(() => expect(findButton(target, 'capital.overview.directDebitMandate.back.label')).toBeDefined());

        findButton(target, 'capital.overview.directDebitMandate.back.label')!.click();
        await nextTick();
        await Promise.resolve();

        expect(onClose).toHaveBeenCalledOnce();
    });

    test('does not emit close when parent closes modal after completion and BentoModal emits close-modal', async () => {
        getDirectDebitMandateCreationData.mockResolvedValue(DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU);
        const { isOpen, onClose, onComplete, target } = renderModal();
        onComplete.mockImplementation(() => {
            isOpen.value = false;
        });

        await vi.waitFor(() => expect(target.querySelector('[data-testid="bento-card"]')).not.toBeNull());

        await selectOption(target, 'capital.overview.directDebitMandate.signerField.label', 'LE322JV223222D5GG42KN6869');
        await checkAuthorization(target);

        findButton(target, 'capital.overview.directDebitMandate.submit.label')!.click();

        await vi.waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
        await nextTick();
        await Promise.resolve();

        expect(onClose).not.toHaveBeenCalled();
    });

    test('emits close once when BentoModal emits close-modal while open', async () => {
        const { isOpen, onClose, target } = renderModal();
        onClose.mockImplementation(() => {
            isOpen.value = false;
        });

        await vi.waitFor(() => expect(target.querySelector('[data-testid="bento-modal-close"]')).not.toBeNull());

        target.querySelector<HTMLButtonElement>('[data-testid="bento-modal-close"]')!.click();
        await nextTick();
        await Promise.resolve();

        expect(onClose).toHaveBeenCalledOnce();
    });
});
