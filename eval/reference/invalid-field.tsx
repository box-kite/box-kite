import Flex from '@box-kite/react/components/flex';
import { Label, P } from '@box-kite/react/components/semantics';
import Textbox from '@box-kite/react/components/textbox';

export default function EmailField() {
  return (
    <Flex d="column" gap={1}>
      <Label props={{ htmlFor: 'email' }}>Email</Label>
      <Textbox id="email" name="email" type="email" props={{ 'aria-invalid': true, 'aria-describedby': 'email-error' }} />
      <P color="red-600" fontSize={14} id="email-error">
        Enter a valid email address
      </P>
    </Flex>
  );
}
