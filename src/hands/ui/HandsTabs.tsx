import { usePathname, useRouter, type Href } from 'expo-router';

import { useSearchParam } from '../../navigation/useSearchParam';
import { Segmented } from '../../ui/Segmented';

const VIEWS = [
  { value: '/', label: 'Lookup' },
  { value: '/chart', label: 'Chart' },
  { value: '/practice', label: 'Practice' },
] as const;

type View = (typeof VIEWS)[number]['value'];

/** Switches between the three Hands views; a picked hand comes along to the chart and back. */
export function HandsTabs() {
  const router = useRouter();
  const pathname = usePathname();
  const hand = useSearchParam('hand');
  const current = VIEWS.find((view) => view.value === pathname)?.value;
  return (
    <Segmented<View>
      role="tab"
      label="Hands"
      segments={VIEWS}
      value={current}
      onChange={(value) => {
        const params = hand && value !== '/practice' ? { hand } : {};
        router.replace({ pathname: value, params } as Href);
      }}
    />
  );
}
