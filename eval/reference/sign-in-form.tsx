import Button from '@box-kite/react/components/button';
import Flex from '@box-kite/react/components/flex';
import Form from '@box-kite/react/components/form';
import { Label } from '@box-kite/react/components/semantics';
import Textbox from '@box-kite/react/components/textbox';

export default function SignInForm() {
  return (
    <Form onSubmit={() => {}}>
      <Flex d="column" gap={4}>
        <Label props={{ htmlFor: 'email' }}>Email</Label>
        <Textbox id="email" name="email" type="email" />
        <Label props={{ htmlFor: 'password' }}>Password</Label>
        <Textbox id="password" name="password" type="password" />
        <Button type="submit">Sign in</Button>
      </Flex>
    </Form>
  );
}
