import Button from '@box-kite/react/components/button';
import Flex from '@box-kite/react/components/flex';
import { H2 } from '@box-kite/react/components/semantics';

export default function InboxToolbar() {
  return (
    <Flex ai="center" jc="space-between">
      <H2 fontSize={18}>Inbox</H2>
      <Flex ai="center" gap={3}>
        <Button variant="secondary">Archive</Button>
        <Button>Delete</Button>
      </Flex>
    </Flex>
  );
}
