import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';

export function IsAfterDate(
  property: string,
  validationOptions?: ValidationOptions,
) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isAfterDate',
      target: object.constructor,
      propertyName,
      constraints: [property],
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
          const [relatedPropertyName] = args.constraints;
          const relatedValue =
            // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
            (args.object as Record<string, unknown>)[relatedPropertyName];

          if (!value || !relatedValue) {
            return true;
          }

          // eslint-disable-next-line @typescript-eslint/no-base-to-string
          const end = value instanceof Date ? value : new Date(String(value));
          const start =
            relatedValue instanceof Date
              ? relatedValue
              : // eslint-disable-next-line @typescript-eslint/no-base-to-string
                new Date(String(relatedValue));

          if (Number.isNaN(end.getTime()) || Number.isNaN(start.getTime())) {
            return false;
          }

          return end.getTime() >= start.getTime();
        },
        defaultMessage(args: ValidationArguments) {
          // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
          const [relatedPropertyName] = args.constraints;
          return `${args.property} harus sama atau setelah ${relatedPropertyName}`;
        },
      },
    });
  };
}
