<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
    BentoAlert,
    BentoCard,
    BentoCheckbox,
    BentoDivider,
    BentoDropdown,
    BentoInfoIcon,
    BentoLink,
    BentoLoadingSkeletonShape,
    BentoModal,
    BentoTypography,
    type BentoButtonActionsList,
} from '@adyen/bento-vue3';
import {
    getDirectDebitAccountIdentifierLabelKey,
    getDirectDebitProviderInfoKey,
    getSignatoryDisplayLabel,
    getTransferInstrumentDisplayLabel,
} from '@integration-components/capital/domain';
import { getBentoLoadingActionState } from '@integration-components/composables-vue';
import { useCoreContext } from '@integration-components/core/vue';
import CapitalError from '../../../shared/CapitalError.vue';
import { useDirectDebitMandate } from '../../composables/useDirectDebitMandate';
import styles from './DirectDebitMandateModal.module.scss';

const AGREEMENT_LINK_PLACEHOLDER = '__AGREEMENT_LINK_PLACEHOLDER__';

const props = defineProps<{
    grantId: string;
    isOpen: boolean;
    region?: string;
    onContactSupport?: () => void;
}>();

const emit = defineEmits<{
    close: [];
    complete: [];
}>();

const { i18n } = useCoreContext();

const { isLoading, isSubmitting, loadError, mandateData, resetSubmitError, submitError, submitMandate } = useDirectDebitMandate(
    () => props.isOpen,
    () => props.grantId
);

const selectedTransferInstrumentId = ref('');
const selectedSignatoryReference = ref('');
const isAuthorized = ref(false);

const borrowerLegalName = computed(() => mandateData.value?.borrowerLegalName?.trim() ?? '');
const advanceNoticeDays = computed(() => mandateData.value?.advanceNoticeDays);
const hasValidAdvanceNoticeDays = computed(
    () => typeof advanceNoticeDays.value === 'number' && Number.isFinite(advanceNoticeDays.value) && advanceNoticeDays.value > 0
);
const transferInstruments = computed(() => mandateData.value?.transferInstrumentDetails ?? []);
const signatories = computed(() => mandateData.value?.signatoryDetails ?? []);
const isSingleAccount = computed(() => transferInstruments.value.length === 1);
const hasRequiredOptions = computed(
    () => !!borrowerLegalName.value && hasValidAdvanceNoticeDays.value && transferInstruments.value.length > 0 && signatories.value.length > 0
);
const showFooterActions = computed(() => !isLoading.value && !loadError.value && !!mandateData.value);

const selectedTransferInstrument = computed(() => transferInstruments.value.find(instrument => instrument.id === selectedTransferInstrumentId.value));

const transferInstrumentDropdownItems = computed(() =>
    transferInstruments.value.map(instrument => ({
        label: getTransferInstrumentDisplayLabel(instrument),
        value: instrument.id,
    }))
);

const signatoryDropdownItems = computed(() =>
    signatories.value.map(signatory => ({
        label: getSignatoryDisplayLabel(signatory),
        value: signatory.legalEntityReference,
    }))
);

const providerInfo = computed(() => {
    const key = getDirectDebitProviderInfoKey(props.region);
    return key ? i18n.get(key) : undefined;
});

const accountIdentifierLabel = computed(() => i18n.get(getDirectDebitAccountIdentifierLabelKey(props.region)));
const agreementName = computed(() => i18n.get('capital.overview.directDebitMandate.agreementName'));
const authorizationParts = computed(() =>
    i18n
        .get(
            isSingleAccount.value
                ? 'capital.overview.directDebitMandate.singleAccountAuthorization'
                : 'capital.overview.directDebitMandate.authorization',
            {
                values: {
                    agreement: AGREEMENT_LINK_PLACEHOLDER,
                    borrowerLegalName: borrowerLegalName.value,
                },
            }
        )
        .split(AGREEMENT_LINK_PLACEHOLDER)
);

const canSubmit = computed(
    () =>
        hasRequiredOptions.value &&
        !!borrowerLegalName.value &&
        hasValidAdvanceNoticeDays.value &&
        !!selectedTransferInstrumentId.value &&
        !!selectedSignatoryReference.value &&
        isAuthorized.value &&
        !isSubmitting.value
);

const resetForm = () => {
    selectedTransferInstrumentId.value = '';
    selectedSignatoryReference.value = '';
    isAuthorized.value = false;
    resetSubmitError();
};

watch(
    () => props.isOpen,
    isOpen => {
        if (!isOpen) {
            resetForm();
        }
    }
);

watch(
    transferInstruments,
    instruments => {
        if (instruments.length > 0 && !instruments.some(instrument => instrument.id === selectedTransferInstrumentId.value)) {
            selectedTransferInstrumentId.value = instruments[0]?.id ?? '';
        } else if (instruments.length === 0) {
            selectedTransferInstrumentId.value = '';
        }
    },
    { immediate: true }
);

const extractDropdownValue = (value: string | number | { value?: string | number } | Array<unknown> | null | undefined): string => {
    if (Array.isArray(value)) return '';
    const nextValue = typeof value === 'object' && value !== null ? value.value : value;
    return nextValue == null ? '' : String(nextValue);
};

const handleTransferInstrumentChange = (value: Parameters<typeof extractDropdownValue>[0]) => {
    selectedTransferInstrumentId.value = extractDropdownValue(value);
};

const handleSignatoryChange = (value: Parameters<typeof extractDropdownValue>[0]) => {
    selectedSignatoryReference.value = extractDropdownValue(value);
};

const handleClose = () => {
    // BentoModal also emits close-modal after its hide animation completes when isOpen transitions to false.
    if (isSubmitting.value || !props.isOpen) return;
    emit('close');
};

const handleSubmit = async () => {
    if (!canSubmit.value) return;
    const isSuccess = await submitMandate(selectedSignatoryReference.value, selectedTransferInstrumentId.value);
    if (isSuccess) {
        emit('complete');
    }
};

const actionButtons = computed<BentoButtonActionsList>(() => [
    {
        title: i18n.get('capital.overview.directDebitMandate.submit.label'),
        variant: 'primary',
        ...getBentoLoadingActionState(isSubmitting.value, !canSubmit.value),
        event: handleSubmit,
    },
    {
        title: i18n.get('capital.overview.directDebitMandate.back.label'),
        variant: 'secondary',
        disabled: isSubmitting.value,
        event: handleClose,
    },
]);
</script>

<template>
    <BentoModal :is-open="props.isOpen" size="medium" :actions="showFooterActions ? actionButtons : undefined" @close-modal="handleClose">
        <BentoTypography el="span" variant="title" medium>
            {{ i18n.get('capital.overview.directDebitMandate.title') }}
        </BentoTypography>
        <template #content>
            <div v-if="isLoading" :class="styles.skeleton" aria-busy="true">
                <BentoLoadingSkeletonShape variant="rectangle" height="48px" />
                <BentoLoadingSkeletonShape variant="rectangle" height="56px" />
                <BentoLoadingSkeletonShape variant="rectangle" height="56px" />
                <BentoLoadingSkeletonShape variant="rectangle" height="40px" />
            </div>
            <CapitalError v-else-if="loadError" :error="loadError" :on-contact-support="props.onContactSupport" :on-go-back="handleClose" />
            <div v-else-if="mandateData" :class="styles.root" data-testid="direct-debit-mandate-modal">
                <div v-if="providerInfo" :class="styles.headerSubtitle">
                    <BentoTypography variant="body" :class="styles.secondaryText">
                        {{ providerInfo }}
                    </BentoTypography>
                    <BentoDivider />
                </div>

                <div :class="styles.intro">
                    <BentoTypography variant="body">
                        {{
                            i18n.get(
                                isSingleAccount
                                    ? 'capital.overview.directDebitMandate.singleAccountIntro'
                                    : 'capital.overview.directDebitMandate.intro'
                            )
                        }}
                    </BentoTypography>
                    <BentoTypography v-if="hasValidAdvanceNoticeDays" variant="body">
                        {{
                            i18n.get('capital.overview.directDebitMandate.notice', {
                                values: { advanceNoticeDays: String(advanceNoticeDays) },
                            })
                        }}
                    </BentoTypography>
                </div>

                <BentoAlert v-if="!hasRequiredOptions" type="warning" role="alert">
                    {{ i18n.get('capital.overview.directDebitMandate.errors.missingOptions') }}
                </BentoAlert>

                <template v-else>
                    <div :class="styles.section">
                        <div v-if="isSingleAccount && selectedTransferInstrument" :class="styles.singleAccountField">
                            <div :class="styles.singleAccountLabel">
                                <BentoTypography el="span" variant="body" stronger>
                                    {{ i18n.get('capital.overview.directDebitMandate.singleAccount.label') }}
                                </BentoTypography>
                                <BentoInfoIcon :tooltip-text="i18n.get('capital.overview.directDebitMandate.singleAccount.info')" />
                            </div>
                            <BentoTypography variant="body">
                                {{ getTransferInstrumentDisplayLabel(selectedTransferInstrument) }}
                            </BentoTypography>
                        </div>

                        <BentoDropdown
                            v-else
                            required
                            :disabled="isSubmitting"
                            :items="transferInstrumentDropdownItems"
                            :label="i18n.get('capital.overview.directDebitMandate.accountField.label')"
                            :model-value="selectedTransferInstrumentId"
                            :placeholder="i18n.get('capital.overview.directDebitMandate.accountField.placeholder')"
                            @update:model-value="handleTransferInstrumentChange"
                        />

                        <template v-if="selectedTransferInstrument">
                            <BentoCard>
                                {{
                                    i18n.get(
                                        isSingleAccount
                                            ? 'capital.overview.directDebitMandate.singleAccount.title'
                                            : 'capital.overview.directDebitMandate.accountDetails.title'
                                    )
                                }}
                                <template #content>
                                    <dl :class="styles.detailsList">
                                        <div :class="styles.detailItem" :data-list-label="accountIdentifierLabel">
                                            <dt :class="styles.detailTerm">
                                                <BentoTypography el="span" variant="body" :class="styles.secondaryText">
                                                    {{ accountIdentifierLabel }}
                                                </BentoTypography>
                                            </dt>
                                            <dd :class="styles.detailValue">
                                                <BentoTypography el="span" variant="body" stronger>
                                                    {{ getTransferInstrumentDisplayLabel(selectedTransferInstrument) }}
                                                </BentoTypography>
                                            </dd>
                                        </div>
                                    </dl>
                                </template>
                            </BentoCard>

                            <BentoTypography variant="body" :class="styles.secondaryText">
                                {{ i18n.get('capital.overview.directDebitMandate.disclaimer') }}
                            </BentoTypography>
                        </template>
                    </div>

                    <BentoDropdown
                        required
                        :disabled="isSubmitting"
                        :items="signatoryDropdownItems"
                        :label="i18n.get('capital.overview.directDebitMandate.signerField.label')"
                        :model-value="selectedSignatoryReference"
                        :placeholder="i18n.get('capital.overview.directDebitMandate.signerField.placeholder')"
                        @update:model-value="handleSignatoryChange"
                    />

                    <BentoCheckbox v-model="isAuthorized" :disabled="isSubmitting">
                        <template v-for="(part, index) in authorizationParts" :key="index">
                            {{ part }}
                            <BentoLink
                                v-if="index < authorizationParts.length - 1"
                                to="#direct-debit-authorization-agreement"
                                is-not-routing
                                disable-typography
                                @click.prevent
                            >
                                {{ agreementName }}
                            </BentoLink>
                        </template>
                    </BentoCheckbox>
                </template>

                <BentoAlert v-if="submitError" type="critical" role="alert">
                    {{ i18n.get('capital.overview.directDebitMandate.errors.submitFailed') }}
                </BentoAlert>
            </div>
        </template>
    </BentoModal>
</template>
