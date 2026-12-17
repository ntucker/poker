import { usePathname, useRouter } from 'expo-router';

import { Segmented } from '../../ui/Segmented';

const VIEWS = [
  { value: '/outs', label: 'Quick' },
  { value: '/outs/hand', label: 'My hand' },
] as const;

type View = (typeof VIEWS)[number]['value'];

/** Switches between naming the draw and picking the cards. */
export function OutsTabs() {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Segmented<View>
      role="tab"
      label="Outs"
      segments={VIEWS}
      value={VIEWS.find((view) => view.value === pathname)?.value}
      onChange={(value) => router.replace(value)}
    />
  );
}
