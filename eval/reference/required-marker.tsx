import { Label } from '@box-kite/react/components/semantics';

export default function FullNameLabel() {
  return (
    <Label props={{ htmlFor: 'full-name' }} after={{ content: '*', color: 'red-500', ms: 1 }}>
      Full name
    </Label>
  );
}
