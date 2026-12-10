import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  MinLength,
  MaxLength,
  IsDateString,
  IsNotEmpty,
} from 'class-validator';

export class RecommendedTaskDto {
  @ApiProperty({
    minLength: 5,
    maxLength: 50,
  })
  @IsNotEmpty()
  @IsString()
  @MinLength(5)
  @MaxLength(50)
  title!: string;

  @ApiProperty({
    minLength: 10,
    maxLength: 100,
  })
  @IsNotEmpty()
  @IsString()
  @MinLength(10)
  @MaxLength(100)
  description!: string;

  @ApiProperty({
    type: 'string',
    format: 'date-time',
  })
  @IsNotEmpty()
  @IsDateString()
  dueDate!: string;
}
