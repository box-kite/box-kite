import Button from '@box-kite/react/components/button';
import Flex from '@box-kite/react/components/flex';
import Form from '@box-kite/react/components/form';

export default function FormFooter() {
  return (
    <Form onSubmit={() => {}}>
      <Flex gap={3} jc="flex-end">
        <Button variant="secondary">Cancel</Button>
        <Button type="submit">Save</Button>
      </Flex>
    </Form>
  );
}
