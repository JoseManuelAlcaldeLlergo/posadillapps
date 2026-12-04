import { memo } from 'react';

import { ListItem } from '@/core/ui';

import { formatVisualCode } from '../codes';
import { lastReadText, sexAndBreed, STATUS_BADGE_TONES } from '../format';
import { STATUS_LABELS } from '../labels';
import type { SheepListItem } from '../repository';

type Props = {
  animal: SheepListItem;
  onPress: (id: number) => void;
};

/** One animal of the flock: ear tag code, sex and breed, status and last reading. */
export const SheepRow = memo(function SheepRow({ animal, onPress }: Props) {
  return (
    <ListItem
      title={formatVisualCode(animal.visualCode)}
      lines={[sexAndBreed(animal), lastReadText(animal.lastReadAt)]}
      badge={STATUS_LABELS[animal.status]}
      badgeTone={STATUS_BADGE_TONES[animal.status]}
      onPress={() => onPress(animal.id)}
    />
  );
});
