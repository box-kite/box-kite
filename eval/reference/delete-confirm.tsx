import Button from '@box-kite/react/components/button';
import { AlertDialog } from '@box-kite/react/components/dialog';
import Flex from '@box-kite/react/components/flex';
import { useRef } from 'react';

export default function DeleteProject() {
  const cancel = useRef<HTMLButtonElement>(null);

  return (
    <AlertDialog initialFocus={cancel} trigger={(trigger) => <Button {...trigger}>Delete project</Button>}>
      <AlertDialog.Title>Delete this project?</AlertDialog.Title>
      <AlertDialog.Description>This cannot be undone.</AlertDialog.Description>
      <Flex gap={3} jc="flex-end" mt={6}>
        <Button ref={cancel} variant="secondary">
          Cancel
        </Button>
        <Button>Delete</Button>
      </Flex>
    </AlertDialog>
  );
}
