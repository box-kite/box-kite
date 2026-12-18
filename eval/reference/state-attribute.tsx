import Button from '@box-kite/react/components/button';
import Flex from '@box-kite/react/components/flex';

const segment = { variant: 'ghost', dataAttr: { 'state=active': { bgColor: 'white', shadow: 'sm' } } } as const;

export default function RangeControl() {
  return (
    <Flex gap={1} p={1} borderRadius={2} bgColor="gray-100">
      <Button {...segment} props={{ 'data-state': 'inactive' }}>
        Day
      </Button>
      <Button {...segment} props={{ 'data-state': 'active' }}>
        Week
      </Button>
    </Flex>
  );
}
