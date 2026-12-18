import { Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../theme/useBrand';
import { Segmented } from './Segmented';

export interface YesNoQuestionProps {
  readonly question: string;
  readonly value: 'yes' | 'no' | undefined;
  readonly onChange: (value: 'yes' | 'no') => void;
  /** The words on the two answers. */
  readonly yes: string;
  readonly no: string;
}

/** A question in bold over its two answers; the chosen one stays filled, and can be changed. */
export function YesNoQuestion({ question, value, onChange, yes, no }: YesNoQuestionProps) {
  const brand = useBrand();
  return (
    <View style={styles.question}>
      <Text role="body" style={[styles.ask, { color: brand('text') }]}>
        {question}
      </Text>
      <Segmented
        label={question}
        value={value}
        onChange={onChange}
        segments={[
          { value: 'yes', label: yes },
          { value: 'no', label: no },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  question: { gap: 6 },
  ask: { fontWeight: '600' },
});
