<script setup lang="ts">
import type { AlertEvent, AlertKind } from '~/utils/stream/types';

/**
 * One alert card. The label copy is Spanish (what viewers read), and the variant
 * map is exhaustive over the closed `AlertKind` union, `unknown` included, so a
 * platform addition never renders an empty card.
 */
const LABELS: Readonly<Record<AlertKind, string>> = {
  follow: 'Nuevo follower',
  sub: 'Nueva suscripción',
  resub: 'Suscripción renovada',
  sub_gift: 'Suscripción regalada',
  sub_gift_community: 'Suscripciones regaladas',
  cheer: '¡Gracias por los bits!',
  super_chat: 'Super Chat',
  super_sticker: 'Super Sticker',
  membership_milestone: 'Miembro del mes',
  raid: '¡Llegó un raid!',
  charity: 'Donación benéfica',
  reward_redemption: 'Canje de recompensa',
  kick_gift: 'Kicks regalados',
  stream_online: 'El stream empezó',
  stream_offline: 'El stream terminó',
  unknown: '¡Algo pasó!',
};

const props = defineProps<{
  alert: AlertEvent;
  animation: 'none' | 'fade';
}>();

function detailOf(alert: AlertEvent): readonly string[] {
  const detail: string[] = [];

  // The platform's own display string is authoritative: the overlay never
  // re-derives an exponent Guilliman already resolved.
  if (alert.amount?.displayString) detail.push(alert.amount.displayString);

  if (alert.kind === 'cheer' && alert.count !== null) {
    detail.push(`${alert.count} bits`);
  }
  if (
    (alert.kind === 'sub_gift' ||
      alert.kind === 'sub_gift_community' ||
      alert.kind === 'kick_gift') &&
    alert.count !== null
  ) {
    detail.push(`×${alert.count}`);
  }
  if (alert.kind === 'raid' && alert.count !== null) {
    detail.push(`${alert.count} viewers`);
  }
  if (
    (alert.kind === 'sub' ||
      alert.kind === 'resub' ||
      alert.kind === 'membership_milestone') &&
    alert.tier !== null
  ) {
    detail.push(`Tier ${alert.tier}`);
  }
  if (alert.message !== null) detail.push(alert.message);

  return detail;
}

const label = computed(() => LABELS[props.alert.kind]);
const actor = computed(() => props.alert.actor?.displayName ?? null);
const details = computed(() => detailOf(props.alert));
</script>

<template>
  <Transition name="toast" appear :css="animation === 'fade'">
    <div class="toast" data-alert>
      <p class="toast__label">{{ label }}</p>
      <p v-if="actor" class="toast__actor">{{ actor }}</p>
      <p v-for="detail in details" :key="detail" class="toast__detail">
        {{ detail }}
      </p>
    </div>
  </Transition>
</template>

<style scoped>
.toast {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  width: 100%;
  padding: 1.5rem 2rem;
  border: 1px solid var(--color-line);
  border-radius: 0.75rem;
  background: color-mix(in oklab, var(--color-surface) 92%, transparent);
  box-shadow:
    inset 0 0 5px var(--color-accent),
    0 0 10px var(--color-accent);
  text-align: center;
}

.toast__label {
  margin: 0;
  font-size: var(--text-eyebrow);
  letter-spacing: var(--text-eyebrow--letter-spacing);
  text-transform: uppercase;
  color: var(--color-accent);
}

.toast__actor {
  margin: 0;
  font-size: var(--text-heading);
  font-weight: 600;
  color: var(--color-content);
}

.toast__detail {
  margin: 0;
  font-size: var(--text-small);
  color: var(--color-content-muted);
}

.toast-enter-active {
  transition: opacity 240ms ease-out;
}

.toast-enter-from {
  opacity: 0;
}
</style>
