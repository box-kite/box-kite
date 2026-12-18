import Button from '@box-kite/react/components/button';
import Toaster, { toast } from '@box-kite/react/components/toaster';

export default function SaveButton() {
  return (
    <>
      <Button onClick={() => toast.success('Saved')}>Save</Button>
      <Toaster />
    </>
  );
}
