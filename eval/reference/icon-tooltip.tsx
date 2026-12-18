import Button from '@box-kite/react/components/button';
import Icon from '@box-kite/react/components/icon';
import Tooltip from '@box-kite/react/components/tooltip';
import { Copy } from 'lucide-react';

export default function CopyLinkButton() {
  return (
    <Tooltip content="Copy link">
      {(trigger) => (
        <Button {...trigger} variant="square" props={{ ...trigger.props, 'aria-label': 'Copy link' }}>
          <Icon size={4}>
            <Copy />
          </Icon>
        </Button>
      )}
    </Tooltip>
  );
}
