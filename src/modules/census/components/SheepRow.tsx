import { MaterialCommunityIcons } from "@expo/vector-icons";
import { memo } from "react";

import { ListItem, useThemeColors } from "@/core/ui";

import { formatVisualCode } from "../codes";
import { lastReadText, sexAndBreed, STATUS_BADGE_TONES } from "../format";
import { STATUS_LABELS } from "../labels";
import type { SheepListItem } from "../repository";

type Props = {
  animal: SheepListItem;
  onPress: (id: number) => void;
  onLongPress?: (id: number) => void;
  /** While selecting animals: whether this one is selected; undefined otherwise. */
  selected?: boolean;
};

/** One animal of the flock: ear tag code, sex and breed, status and last reading. */
export const SheepRow = memo(function SheepRow({
  animal,
  onPress,
  onLongPress,
  selected,
}: Props) {
  const colors = useThemeColors();
  return (
    <ListItem
      title={formatVisualCode(animal.visualCode)}
      lines={[sexAndBreed(animal), lastReadText(animal.lastReadAt)]}
      badge={STATUS_LABELS[animal.status]}
      badgeTone={STATUS_BADGE_TONES[animal.status]}
      onPress={() => onPress(animal.id)}
      onLongPress={onLongPress ? () => onLongPress(animal.id) : undefined}
      selected={selected}
      leading={
        selected === undefined ? undefined : (
          <MaterialCommunityIcons
            name={selected ? "checkbox-marked" : "checkbox-blank-outline"}
            size={24}
            color={selected ? colors.primary : colors.textMuted}
          />
        )
      }
    />
  );
});
