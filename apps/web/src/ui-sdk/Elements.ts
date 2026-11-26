import { Html } from '@effect/ui/html'
import { announce as coreAnnounce } from '@ui-sdk/core'
import { createSegmentedControlController } from '@ui-sdk/web/segmented-control'
import { createSwitchController } from '@ui-sdk/web/switch'
import { Schema } from 'effect'

export const uiSdkLoaded =
  typeof createSwitchController === 'function' && typeof createSegmentedControlController === 'function'

export const UiSwitch = Html.customElement({
  tag: 'ui-switch',
  properties: {
    checked: Schema.Boolean,
  },
  events: {
    checkedchange: Schema.Struct({ value: Schema.Boolean }),
  },
})

export const UiSwitchThumb = Html.customElement({
  tag: 'ui-switch-thumb',
})

export const UiSegmentedControl = Html.customElement({
  tag: 'ui-segmented-control',
  properties: {
    value: Schema.String,
  },
  events: {
    valuechange: Schema.Struct({ value: Schema.NullOr(Schema.String) }),
  },
})

export const UiSegmentedControlItem = Html.customElement({
  tag: 'ui-segmented-control-item',
  properties: {
    value: Schema.String,
  },
})

export const UiSegmentedControlIndicator = Html.customElement({
  tag: 'ui-segmented-control-indicator',
})

export const announceStatus = (message: string): void => {
  if (typeof document === 'undefined') return
  coreAnnounce(message, { priority: 'polite' })
}
