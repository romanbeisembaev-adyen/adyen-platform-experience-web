<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { BentoAlert, BentoButton, BentoModal } from '@adyen/bento-vue3';
import CheckmarkIcon from '@adyen/ui-assets-icons-24/vue/checkmark-circle';
import { getMissingActionsMetadata, getNextActionAfterCompletion } from '@integration-components/capital/domain';
import { useConfigContext, useCoreContext, useEventDispatcherContext } from '@integration-components/core/vue';
import type { IContractType, IMissingAction, IMissingActionType } from '@integration-components/types';
import { EMPTY_OBJECT } from '@integration-components/utils';
import { GRANT_ACTION_CONFIGS, sharedCapitalOverviewAnalyticsEventProperties } from '../../../../domain/src/CapitalOverview/constants';
import { useActionsAlertTitles } from '../composables/useActionsAlertTitles';
import styles from './Actions/Actions.module.scss';
import DirectDebitMandateModal from './DirectDebitMandateModal/DirectDebitMandateModal.vue';

const props = defineProps<{
    contractType: IContractType;
    expirationDate?: string;
    grantId: string;
    legalEntityId: string;
    missingActions: IMissingAction[];
    onContactSupport?: () => void;
    region?: string;
}>();

const emit = defineEmits<{
    complete: [];
}>();

const ANALYTICS_EVENT_DELAY_MS = 50;
const core = useCoreContext();
const { i18n, environment: coreEnvironment } = core;
const environment: string = coreEnvironment ? coreEnvironment : 'test';
const config = useConfigContext();
const userEvents = useEventDispatcherContext();
const activeAction = ref<IMissingActionType>();
const completedActions = ref<IMissingActionType[]>([]);
const loadedActions = ref(new Set<IMissingActionType>());
const completedActionsWithoutDelay = new Set<IMissingActionType>();
const closeTimeouts = new Map<IMissingActionType, ReturnType<typeof setTimeout>>();

const missingActionsMetadata = computed(() => getMissingActionsMetadata(props.missingActions, completedActions.value));
const areActionsCompleted = computed(() => missingActionsMetadata.value.areActionsCompleted);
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
const actions = computed(() =>
    props.missingActions.map(action => {
        const actionConfig = GRANT_ACTION_CONFIGS[action.type];
        const isCompleted = completedActions.value.includes(action.type);

        return {
            isCompleted,
            title: i18n.get(isCompleted ? actionConfig.successButtonLabelKey : actionConfig.buttonLabelKey),
            type: action.type,
            variant: (missingActionsMetadata.value.primaryActionType === action.type ? 'primary' : 'secondary') as 'primary' | 'secondary',
        };
    })
);

const fetchToken = async () => {
    const onboardingConfiguration = await config.endpoints.getOnboardingConfiguration?.(EMPTY_OBJECT);
    return { token: onboardingConfiguration?.token ?? '' };
};

const isKycAction = computed(() => activeAction.value === 'AnaCredit' || activeAction.value === 'signToS');

const loadKycComponent = async (actionType: IMissingActionType) => {
    if (actionType === 'signMandate' || loadedActions.value.has(actionType)) {
        return;
    }

    if (actionType === 'AnaCredit') {
        await import('@adyen/kyc-components/business-financing');
    } else {
        await import('@adyen/kyc-components/terms-of-service-management');
    }

    loadedActions.value = new Set(loadedActions.value).add(actionType);
};

const close = () => {
    activeAction.value = undefined;
};

const closeIfActive = (actionType: IMissingActionType) => {
    if (activeAction.value === actionType) {
        close();
    }
};

const completeAction = (actionType: IMissingActionType) => {
    if (!completedActions.value.includes(actionType)) {
        completedActions.value = [...completedActions.value, actionType];
    }

    const nextAction = getNextActionAfterCompletion(actionType, props.missingActions, completedActions.value);
    if (nextAction) {
        activeAction.value = nextAction;
        return;
    }

    closeIfActive(actionType);
};

const handleActionButtonClick = async (actionType: IMissingActionType) => {
    if (actionType === 'signMandate' && completedActions.value.includes('signMandate')) {
        return;
    }

    await loadKycComponent(actionType);
    activeAction.value = actionType;
    userEvents.addEvent?.('Clicked button', {
        ...sharedCapitalOverviewAnalyticsEventProperties,
        subCategory: 'Grant item',
        label: GRANT_ACTION_CONFIGS[actionType].eventLabel,
        contractType: props.contractType,
    });
};

const handleClose = (actionType: IMissingActionType, analyticsProperties: { label: string; subCategory: string }) => {
    // KYC emits `close` before `complete` after a successful submission.
    // Deferring the close keeps the element mounted long enough to receive the completion event,
    // while checking activeAction avoids dismissing a chained next action (e.g. signToS -> signMandate).
    queueMicrotask(() => closeIfActive(actionType));
    const existingTimeout = closeTimeouts.get(actionType);

    if (existingTimeout) {
        clearTimeout(existingTimeout);
        closeIfActive(actionType);
    }

    closeTimeouts.set(
        actionType,
        setTimeout(() => {
            if (!completedActionsWithoutDelay.has(actionType)) {
                userEvents.addEvent?.('Clicked button', {
                    ...sharedCapitalOverviewAnalyticsEventProperties,
                    ...analyticsProperties,
                    contractType: props.contractType,
                });
                closeIfActive(actionType);
            }

            completedActionsWithoutDelay.delete(actionType);
            closeTimeouts.delete(actionType);
        }, ANALYTICS_EVENT_DELAY_MS)
    );
};

const handleBusinessFinancingClose = () => {
    handleClose('AnaCredit', {
        subCategory: 'AnaCredit information',
        label: 'Dismiss AnaCredit information',
    });
};

const handleBusinessFinancingComplete = () => {
    completedActionsWithoutDelay.add('AnaCredit');
    completeAction('AnaCredit');
    userEvents.addEvent?.('Clicked button', {
        ...sharedCapitalOverviewAnalyticsEventProperties,
        subCategory: 'AnaCredit information',
        label: 'Finish AnaCredit information',
        contractType: props.contractType,
    });
};

const handleTermsOfServiceClose = () => {
    handleClose('signToS', {
        subCategory: 'ToS',
        label: 'Dismiss ToS',
    });
};

const handleTermsOfServiceAccept = () => {
    userEvents.addEvent?.('Clicked button', {
        ...sharedCapitalOverviewAnalyticsEventProperties,
        subCategory: 'ToS',
        label: 'Sign ToS',
        contractType: props.contractType,
    });
};

const handleTermsOfServiceComplete = () => {
    completedActionsWithoutDelay.add('signToS');
    completeAction('signToS');
    userEvents.addEvent?.('Clicked button', {
        ...sharedCapitalOverviewAnalyticsEventProperties,
        subCategory: 'ToS',
        label: 'Finish ToS',
        contractType: props.contractType,
    });
};

const handleDirectDebitMandateClose = () => {
    closeIfActive('signMandate');
    userEvents.addEvent?.('Clicked button', {
        ...sharedCapitalOverviewAnalyticsEventProperties,
        subCategory: 'Direct Debit mandate',
        label: 'Dismiss Direct Debit mandate',
        contractType: props.contractType,
    });
};

const handleDirectDebitMandateComplete = () => {
    completeAction('signMandate');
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

onUnmounted(() => {
    closeTimeouts.forEach(timeoutId => clearTimeout(timeoutId));
    closeTimeouts.clear();
});
</script>

<template>
    <BentoAlert :type="areActionsCompleted ? 'highlight' : 'warning'">
        {{ alertTitle }}
        <template v-if="!areActionsCompleted" #actions>
            <div :class="styles.actionButtons" role="group">
                <BentoButton
                    v-for="action in actions"
                    :key="action.type"
                    :class="[styles.actionButton, action.variant === 'secondary' && styles.secondaryButton]"
                    :variant="action.variant"
                    @click="handleActionButtonClick(action.type)"
                >
                    <template v-if="action.isCompleted" #iconLeft>
                        <CheckmarkIcon aria-hidden="true" />
                    </template>
                    {{ action.title }}
                </BentoButton>
            </div>
        </template>
    </BentoAlert>
    <BentoModal v-if="isKycAction" :is-open="isKycAction" :is-dismissible="false" :header-with-border="false" size="large" @close-modal="close">
        <template #content>
            <adyen-business-financing
                v-if="activeAction === 'AnaCredit'"
                :locale.prop="i18n.locale"
                :thememode.prop="core.themeMode"
                :environment.prop="environment"
                :fetchToken.prop="fetchToken"
                :rootlegalentityid.prop="props.legalEntityId"
                @complete="handleBusinessFinancingComplete"
                @close="handleBusinessFinancingClose"
            />
            <adyen-terms-of-service-management
                v-if="activeAction === 'signToS'"
                :locale.prop="i18n.locale"
                :thememode.prop="core.themeMode"
                :environment.prop="environment"
                :fetchToken.prop="fetchToken"
                :rootlegalentityid.prop="props.legalEntityId"
                @accept="handleTermsOfServiceAccept"
                @complete="handleTermsOfServiceComplete"
                @close="handleTermsOfServiceClose"
            />
        </template>
    </BentoModal>
    <DirectDebitMandateModal
        :grant-id="props.grantId"
        :is-open="activeAction === 'signMandate'"
        :on-contact-support="props.onContactSupport"
        :region="props.region"
        @close="handleDirectDebitMandateClose"
        @complete="handleDirectDebitMandateComplete"
    />
</template>
