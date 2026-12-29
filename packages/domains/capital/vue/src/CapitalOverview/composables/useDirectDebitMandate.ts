import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue';
import { getSessionAccountKey } from '@integration-components/capital/domain';
import { useAsyncRequest } from '@integration-components/composables-vue';
import { AdyenPlatformExperienceError, ErrorTypes } from '@integration-components/core';
import { useConfigContext } from '@integration-components/core/vue';
import type { IDirectDebitMandateCreationData } from '@integration-components/types';
import { isFunction } from '@integration-components/utils';

type MandateFetchResult = {
    accountKey: string;
    data: IDirectDebitMandateCreationData;
};

export const useDirectDebitMandate = (isEnabled: MaybeRefOrGetter<boolean>, grantReference: MaybeRefOrGetter<string>) => {
    const config = useConfigContext();
    const fetchRequest = useAsyncRequest<MandateFetchResult>();
    const isSubmitting = ref(false);
    const submitError = ref<Error>();

    const getAccounts = computed(() => config.endpoints.getAccounts);
    const getDirectDebitMandateCreationData = computed(() => config.endpoints.getDirectDebitMandateCreationData);
    const addMandate = computed(() => config.endpoints.addMandate);

    watch(
        [() => toValue(isEnabled), () => toValue(grantReference), getAccounts, getDirectDebitMandateCreationData],
        ([enabled, grantRef, accountsEndpoint, mandateEndpoint]) => {
            fetchRequest.abort();
            submitError.value = undefined;

            if (!enabled) {
                return;
            }

            void fetchRequest.execute(async signal => {
                if (!isFunction(accountsEndpoint) || !isFunction(mandateEndpoint)) {
                    throw new AdyenPlatformExperienceError(ErrorTypes.ERROR, undefined, 'Direct debit mandate endpoints are not available');
                }

                const accountsResponse = await accountsEndpoint({ signal });
                const accountKey = getSessionAccountKey(accountsResponse?.data ?? []);

                if (!accountKey) {
                    throw new AdyenPlatformExperienceError(ErrorTypes.ERROR, undefined, 'No account key available for direct debit mandate');
                }

                const data = await mandateEndpoint({ signal }, { path: { accountKey, grantReference: grantRef } });
                return { accountKey, data };
            });
        },
        { immediate: true }
    );

    const submitMandate = async (signatoryLegalEntityReference: string, transferInstrumentId: string): Promise<boolean> => {
        const accountKey = fetchRequest.data.value?.accountKey;
        const addMandateEndpoint = addMandate.value;

        if (!accountKey || !isFunction(addMandateEndpoint) || isSubmitting.value) {
            return false;
        }

        isSubmitting.value = true;
        submitError.value = undefined;

        try {
            await addMandateEndpoint(
                {
                    contentType: 'application/json',
                    body: {
                        signatoryLegalEntityReference,
                        transferInstrumentIds: [transferInstrumentId],
                    },
                },
                {
                    path: {
                        accountKey,
                        grantReference: toValue(grantReference),
                    },
                }
            );
            return true;
        } catch (error) {
            submitError.value = error instanceof Error ? error : new Error('Failed to submit direct debit mandate');
            return false;
        } finally {
            isSubmitting.value = false;
        }
    };

    const resetSubmitError = () => {
        submitError.value = undefined;
    };

    const mandateData = computed(() => fetchRequest.data.value?.data);
    const hasNoEndpoints = computed(() => !isFunction(addMandate.value));

    return {
        hasNoEndpoints,
        isLoading: fetchRequest.isLoading,
        isSubmitting,
        loadError: fetchRequest.error,
        mandateData,
        resetSubmitError,
        submitError,
        submitMandate,
    } as const;
};
