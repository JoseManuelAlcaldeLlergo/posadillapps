import { router } from 'expo-router';
import { SectionList, StyleSheet, View } from 'react-native';

import { BackupReminder } from '@/core/backup/BackupReminder';
import {
  CenteredMessage,
  groupByCategory,
  ModuleCard,
  Screen,
  SectionHeader,
  spacing,
} from '@/core/ui';
import { modules } from '@/modules/registry';

const sections = groupByCategory(modules);

/** Documentación tab: the record modules, grouped by category. */
export default function HomeScreen() {
  return (
    <Screen insideTabs>
      <SectionList
        sections={sections}
        keyExtractor={(entry) => entry.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <BackupReminder />
            {modules.length === 0 ? (
              <CenteredMessage
                title="Todavía no hay módulos"
                message="Los registros de la explotación aparecerán aquí."
              />
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <SectionHeader title={section.title} />
          </View>
        )}
        renderItem={({ item }) => (
          <ModuleCard
            title={item.title}
            subtitle={item.description}
            icon={item.icon}
            category={item.category}
            onPress={() => router.push(item.route)}
          />
        )}
        ItemSeparatorComponent={Separator}
      />
    </Screen>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: spacing.xl },
  header: { gap: spacing.md },
  sectionHeader: { paddingTop: spacing.sm },
  separator: { height: spacing.md },
});
