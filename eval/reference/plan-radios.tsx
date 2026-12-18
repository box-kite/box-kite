import RadioGroup from '@box-kite/react/components/radioGroup';

export default function PlanChoice() {
  return (
    <RadioGroup label="Plan" name="plan" defaultValue="free">
      <RadioGroup.Item value="free" label="Free" />
      <RadioGroup.Item value="pro" label="Pro" />
      <RadioGroup.Item value="team" label="Team" />
    </RadioGroup>
  );
}
