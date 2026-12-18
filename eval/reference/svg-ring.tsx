import { Circle, Svg } from '@box-kite/react/components/svg';

export default function LoadingRing() {
  return (
    <Svg viewBox="0 0 48 48" width={12} label="Loading">
      <Circle cx={24} cy={24} r={20} fill="none" stroke="blue-500" strokeWidth={4} />
    </Svg>
  );
}
