/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import { AdyenPlatformExperienceError } from '@integration-components/core';
import { useConfigContext } from '@integration-components/core/vue';
import { CAPITAL_SESSION_ACCOUNTS, DIRECT_DEBIT_MANDATE_DATA_MULTI_EU, DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU } from '../../../../mocks/mock-data';
import { useDirectDebitMandate } from './useDirectDebitMandate';

vi.mock('@adyen/bento-vue3', () => ({}));

vi.mock('@integration-components/core/vue', () => ({
    useConfigContext: vi.fn(),
}));

describe('useDirectDebitMandate', () => {
    const getAccounts = vi.fn();
    const getDirectDebitMandateCreationData = vi.fn();
    const addMandate = vi.fn();
    let app: App | undefined;

    const mountComposable = (initialEnabled = true, initialGrantReference = 'GRANT_123') => {
        const isEnabled = ref(initialEnabled);
        const grantReference = ref(initialGrantReference);
        let state!: ReturnType<typeof useDirectDebitMandate>;

        app = createApp(
            defineComponent({
                setup() {
                    state = useDirectDebitMandate(
                        () => isEnabled.value,
                        () => grantReference.value
                    );
                    return () => h('div');
                },
            })
        );
        app.mount(document.createElement('div'));
        return { isEnabled, grantReference, state };
    };

    beforeEach(() => {
        vi.clearAllMocks();
        getAccounts.mockResolvedValue({ data: CAPITAL_SESSION_ACCOUNTS });
        getDirectDebitMandateCreationData.mockResolvedValue(DIRECT_DEBIT_MANDATE_DATA_MULTI_EU);
        addMandate.mockResolvedValue(null);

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

    test('does not fetch while disabled and fetches accounts and mandate data when enabled', async () => {
        const { isEnabled, state } = mountComposable(false, 'GRANT_999');

        expect(getAccounts).not.toHaveBeenCalled();
        expect(state.mandateData.value).toBeUndefined();

        isEnabled.value = true;

        await vi.waitFor(() => expect(state.mandateData.value).toEqual(DIRECT_DEBIT_MANDATE_DATA_MULTI_EU));
        expect(getAccounts).toHaveBeenCalledExactlyOnceWith({ signal: expect.any(AbortSignal) });
        expect(getDirectDebitMandateCreationData).toHaveBeenCalledExactlyOnceWith(
            { signal: expect.any(AbortSignal) },
            {
                path: {
                    accountKey: CAPITAL_SESSION_ACCOUNTS[0]!.accountKey,
                    grantReference: 'GRANT_999',
                },
            }
        );
        expect(state.isLoading.value).toBe(false);
        expect(state.loadError.value).toBeUndefined();
    });

    test('aborts in-flight fetch when grantReference changes and ignores stale response', async () => {
        let resolveFirst!: (value: typeof DIRECT_DEBIT_MANDATE_DATA_MULTI_EU) => void;
        let resolveSecond!: (value: typeof DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU) => void;
        getDirectDebitMandateCreationData
            .mockImplementationOnce(() => new Promise(resolve => (resolveFirst = resolve)))
            .mockImplementationOnce(() => new Promise(resolve => (resolveSecond = resolve)));

        const { grantReference, state } = mountComposable(true, 'GRANT_1');

        await vi.waitFor(() => expect(getDirectDebitMandateCreationData).toHaveBeenCalledTimes(1));
        const firstSignal = getDirectDebitMandateCreationData.mock.calls[0]![0].signal as AbortSignal;

        grantReference.value = 'GRANT_2';
        await vi.waitFor(() => expect(getDirectDebitMandateCreationData).toHaveBeenCalledTimes(2));

        expect(firstSignal.aborted).toBe(true);

        resolveSecond(DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU);
        await vi.waitFor(() => expect(state.mandateData.value).toEqual(DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU));

        resolveFirst(DIRECT_DEBIT_MANDATE_DATA_MULTI_EU);
        await nextTick();

        expect(state.mandateData.value).toEqual(DIRECT_DEBIT_MANDATE_DATA_SINGLE_EU);
    });

    test('sets loadError when required read endpoints are missing', async () => {
        vi.mocked(useConfigContext).mockReturnValue({
            endpoints: { addMandate },
        } as unknown as ReturnType<typeof useConfigContext>);

        const { state } = mountComposable(true);

        await vi.waitFor(() => expect(state.loadError.value).toBeInstanceOf(AdyenPlatformExperienceError));
        expect(state.loadError.value).toMatchObject({ message: 'Direct debit mandate endpoints are not available' });
    });

    test('sets loadError when no session account key is returned', async () => {
        getAccounts.mockResolvedValue({ data: [] });

        const { state } = mountComposable(true);

        await vi.waitFor(() => expect(state.loadError.value).toBeInstanceOf(AdyenPlatformExperienceError));
        expect(state.loadError.value).toMatchObject({ message: 'No account key available for direct debit mandate' });
        expect(getDirectDebitMandateCreationData).not.toHaveBeenCalled();
    });

    test('reports hasNoEndpoints based on addMandate availability', () => {
        const { state } = mountComposable(false);
        expect(state.hasNoEndpoints.value).toBe(false);
        app?.unmount();

        vi.mocked(useConfigContext).mockReturnValue({
            endpoints: { getAccounts, getDirectDebitMandateCreationData },
        } as unknown as ReturnType<typeof useConfigContext>);

        const { state: stateWithoutAdd } = mountComposable(false);
        expect(stateWithoutAdd.hasNoEndpoints.value).toBe(true);
    });

    test('submits mandate payload, tracks isSubmitting, and ignores duplicate concurrent submissions', async () => {
        let resolveSubmit!: () => void;
        addMandate.mockImplementationOnce(() => new Promise<void>(resolve => (resolveSubmit = resolve)));

        const { state } = mountComposable(true, 'GRANT_SUBMIT');
        await vi.waitFor(() => expect(state.mandateData.value).toBeDefined());

        const firstPromise = state.submitMandate('LE_123', 'SE_456');
        expect(state.isSubmitting.value).toBe(true);

        // Concurrent submission should be ignored while in flight
        await expect(state.submitMandate('LE_123', 'SE_456')).resolves.toBe(false);
        expect(addMandate).toHaveBeenCalledTimes(1);

        resolveSubmit();
        await expect(firstPromise).resolves.toBe(true);
        expect(state.isSubmitting.value).toBe(false);
        expect(state.submitError.value).toBeUndefined();
        expect(addMandate).toHaveBeenCalledWith(
            {
                contentType: 'application/json',
                body: {
                    signatoryLegalEntityReference: 'LE_123',
                    transferInstrumentIds: ['SE_456'],
                },
            },
            {
                path: {
                    accountKey: CAPITAL_SESSION_ACCOUNTS[0]!.accountKey,
                    grantReference: 'GRANT_SUBMIT',
                },
            }
        );
    });

    test('returns false from submitMandate when accountKey is not loaded yet', async () => {
        const { state } = mountComposable(false);

        await expect(state.submitMandate('LE_123', 'SE_456')).resolves.toBe(false);
        expect(addMandate).not.toHaveBeenCalled();
    });

    test('captures Error and non-Error submit failures and clears submitError via resetSubmitError', async () => {
        const { state } = mountComposable(true);
        await vi.waitFor(() => expect(state.mandateData.value).toBeDefined());

        const submitErr = new Error('Server rejected mandate');
        addMandate.mockRejectedValueOnce(submitErr);

        await expect(state.submitMandate('LE_123', 'SE_456')).resolves.toBe(false);
        expect(state.submitError.value).toBe(submitErr);

        state.resetSubmitError();
        expect(state.submitError.value).toBeUndefined();

        addMandate.mockRejectedValueOnce('unexpected failure');
        await expect(state.submitMandate('LE_123', 'SE_456')).resolves.toBe(false);
        expect(state.submitError.value?.message).toBe('Failed to submit direct debit mandate');
    });
});
