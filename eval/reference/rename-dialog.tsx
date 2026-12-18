import Button from '@box-kite/react/components/button';
import Dialog from '@box-kite/react/components/dialog';
import Flex from '@box-kite/react/components/flex';
import { Label } from '@box-kite/react/components/semantics';
import Textbox from '@box-kite/react/components/textbox';

export default function RenameFile() {
  return (
    <Dialog trigger={(trigger) => <Button {...trigger}>Rename</Button>}>
      <Dialog.Title>Rename file</Dialog.Title>
      <Flex d="column" gap={2} mt={4}>
        <Label props={{ htmlFor: 'file-name' }}>File name</Label>
        <Textbox id="file-name" name="fileName" />
      </Flex>
      <Flex gap={3} jc="flex-end" mt={6}>
        <Button variant="secondary">Cancel</Button>
        <Button>Save</Button>
      </Flex>
    </Dialog>
  );
}
