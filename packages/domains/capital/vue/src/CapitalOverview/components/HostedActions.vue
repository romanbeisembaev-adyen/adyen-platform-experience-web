<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { BentoAlert, BentoButton } from '@adyen/bento-vue3';
import CheckmarkIcon from '@adyen/ui-assets-icons-24/vue/checkmark-circle';
import { getMissingActionsMetadata } from '@integration-components/capital/domain';
import { useCoreContext, useEventDispatcherContext } from '@integration-components/core/vue';
import type { IContractType, IMissingAction, IMissingActionType } from '@integration-components/types';
import { GRANT_ACTION_CONFIGS, sharedCapitalOverviewAnalyticsEventProperties } from '../../../../domain/src/CapitalOverview/constants';
import { useActionsAlertTitles } from '../composables/useActionsAlertTitles';
import { useHostedAction } from '../composables/useHostedAction';
import styles from './Actions/Actions.module.scss';
import DirectDebitMandateModal from './DirectDebitMandateModal/DirectDebitMandateModal.vue';

const props = defineProps<{
    contractType: IContractType;
    expirationDate?: string;
    grantId: string;
    missingActions: IMissingAction[];
    onContactSupport?: () => void;
    region?: string;
}>();

const emit = defineEmits<{
    complete: [];
}>();

const { i18n, refreshComponent } = useCoreContext();
const userEvents = useEventDispatcherContext();
const { error, handleActionClick, loadingAction } = useHostedAction(() => props.contractType);
const isDirectDebitModalOpen = ref(false);
const completedActions = ref<IMissingActionType[]>([]);

const areActionsCompleted = computed(() => getMissingActionsMetadata(props.missingActions, completedActions.value).areActionsCompleted);
const alertTitles = useActionsAlertTitles(
    () => props.expirationDate,
    () => props.contractType
);
const alertTitle = computed(() => {
    if (areActionsCompleted.value) {
        return i18n.get('capital.overview.grantAlerts.actionsCompleted');
    }

    return props.missingActions.length > 1 ? alertTitles.value.multiple : alertTitles.value.single;
});

const handleButtonClick = (actionType: IMissingActionType) => {
    if (actionType === 'signMandate') {
        if (completedActions.value.includes('signMandate')) {
            return;
        }
        isDirectDebitModalOpen.value = true;
        userEvents.addEvent?.('Clicked button', {
            ...sharedCapitalOverviewAnalyticsEventProperties,
            subCategory: 'Grant item',
            label: GRANT_ACTION_CONFIGS.signMandate.eventLabel,
            contractType: props.contractType,
        });
        return;
    }

    handleActionClick(actionType);
};

const handleDirectDebitModalClose = () => {
    isDirectDebitModalOpen.value = false;
    userEvents.addEvent?.('Clicked button', {
        ...sharedCapitalOverviewAnalyticsEventProperties,
        subCategory: 'Direct Debit mandate',
        label: 'Dismiss Direct Debit mandate',
        contractType: props.contractType,
    });
};

const handleDirectDebitModalComplete = () => {
    if (!completedActions.value.includes('signMandate')) {
        completedActions.value = [...completedActions.value, 'signMandate'];
    }
    isDirectDebitModalOpen.value = false;
    userEvents.addEvent?.('Clicked button', {
        ...sharedCapitalOverviewAnalyticsEventProperties,
        subCategory: 'Direct Debit mandate',
        label: 'Finish Direct Debit mandate',
        contractType: props.contractType,
    });
};

watch(areActionsCompleted, isComplete => {
    if (isComplete) {
        emit('complete');
    }
});
</script>

<template>
    <BentoAlert v-if="error" type="critical">
        {{ i18n.get('capital.overview.grantAlerts.somethingWentWrong') }}
        <template #actions>
            <BentoButton variant="tertiary" @click="refreshComponent">
                {{ i18n.get('capital.common.refresh.label') }}
            </BentoButton>
        </template>
    </BentoAlert>
    <BentoAlert v-else :type="areActionsCompleted ? 'highlight' : 'warning'">
        {{ alertTitle }}
        <template v-if="!areActionsCompleted" #actions>
            <div :class="styles.hostedActionButtons">
                <BentoButton
                    v-for="action in props.missingActions"
                    :key="action.type"
                    variant="tertiary"
                    :disabled="!!loadingAction"
                    :state="loadingAction === action.type ? 'loading' : undefined"
                    @click="handleButtonClick(action.type)"
                >
                    <template v-if="completedActions.includes(action.type)" #iconLeft>
                        <CheckmarkIcon aria-hidden="true" />
                    </template>
                    {{
                        i18n.get(
                            completedActions.includes(action.type)
                                ? GRANT_ACTION_CONFIGS[action.type].successButtonLabelKey
                                : GRANT_ACTION_CONFIGS[action.type].buttonLabelKey
                        )
                    }}
                </BentoButton>
            </div>
        </template>
    </BentoAlert>
    <DirectDebitMandateModal
        :grant-id="props.grantId"
        :is-open="isDirectDebitModalOpen"
        :on-contact-support="props.onContactSupport"
        :region="props.region"
        @close="handleDirectDebitModalClose"
        @complete="handleDirectDebitModalComplete"
    />
</template>
