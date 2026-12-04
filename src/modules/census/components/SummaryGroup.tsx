import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, spacing, typography, useThemeColors, type IconName } from '@/core/ui';

type Props = {
  icon: IconName;
  title: string;
  /** What happens to these animals when the import is confirmed. */
  description: string;
  count: number;
  /** One line per animal or error, shown when the group is opened. */
  details: string[];
  /** Icon color, e.g. `warning` for groups that need attention. */
  tone?: 'primary' | 'warning' | 'danger' | 'muted';
};

/** A group of the reconciliation summary: tap to see its animals. */
export function SummaryGroup({ icon, title, description, count, details, tone = 'primary' }: Props) {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const iconColor = {
    primary: colors.primary,
    warning: colors.warning,
    danger: colors.danger,
    muted: colors.textMuted,
  }[tone];
  const canOpen = details.length > 0;
  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceContainer }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open, disabled: !canOpen }}
        accessibilityLabel={`${title}: ${count}. ${description}`}
        disabled={!canOpen}
        onPress={() => setOpen(!open)}
        android_ripple={{ color: colors.ripple }}
        style={styles.header}
      >
        <MaterialCommunityIcons name={icon} size={24} color={iconColor} />
        <View style={styles.texts}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>{title}</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>{description}</Text>
        </View>
        <Text style={[typography.number, { color: colors.text }]}>{count}</Text>
        {canOpen ? (
          <MaterialCommunityIcons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={24}
            color={colors.textMuted}
          />
        ) : null}
      </Pressable>
      {open ? (
        <View style={[styles.details, { borderTopColor: colors.outlineVariant }]}>
          <Text selectable style={[typography.number, { color: colors.text }]}>
            {details.join('\n')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + spacing.xs,
    padding: spacing.md,
    minHeight: 48,
  },
  texts: { flex: 1, gap: spacing.xxs },
  details: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
