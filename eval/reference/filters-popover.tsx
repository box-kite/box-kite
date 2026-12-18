import Button from '@box-kite/react/components/button';
import Checkbox from '@box-kite/react/components/checkbox';
import Flex from '@box-kite/react/components/flex';
import Popover from '@box-kite/react/components/popover';

export default function Filters() {
  return (
    <Popover label="Filters" trigger={(trigger) => <Button {...trigger}>Filters</Button>}>
      <Flex d="column" gap={2}>
        <Checkbox label="Only mine" />
        <Checkbox label="Include archived" />
      </Flex>
    </Popover>
  );
}
