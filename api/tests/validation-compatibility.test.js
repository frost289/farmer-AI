import { describe, expect, test, jest } from '@jest/globals';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { askSchema } from '../src/modules/advisory/advisory.validation.js';
import { createAlertSchema } from '../src/modules/alerts/alerts.validation.js';
import { registerSchema } from '../src/modules/auth/auth.validation.js';
import {
  createDiagnosisSchema,
  listDiagnosesSchema,
} from '../src/modules/diagnoses/diagnoses.validation.js';
import {
  cropRecsQuery,
  readinessQuery,
} from '../src/modules/recommendations/recommendations.validation.js';
import { weatherQuerySchema } from '../src/modules/weather/weather.validation.js';
import { idParamSchema, paginationSchema } from '../src/utils/schemas.js';

const zeroUuid = '00000000-0000-0000-0000-000000000000';
const nonStandardVariant = '550e8400-e29b-41d4-0716-446655440000';
const malformedGuids = ['not-a-guid', '550e8400-e29b-41d4-a716-44665544000z'];

function expectGuidField(schema, field, requiredFields = {}) {
  for (const id of [zeroUuid, nonStandardVariant]) {
    expect(schema.safeParse({ ...requiredFields, [field]: id }).success).toBe(true);
  }

  for (const id of malformedGuids) {
    expect(schema.safeParse({ ...requiredFields, [field]: id }).success).toBe(false);
  }
}

describe('Zod 4 compatibility', () => {
  test('preserves Zod 3 UUID-shaped values while rejecting malformed values', () => {
    expect(idParamSchema.parse({ id: zeroUuid }).id).toBe(zeroUuid);
    expect(idParamSchema.parse({ id: nonStandardVariant }).id).toBe(nonStandardVariant);
    expect(idParamSchema.safeParse({ id: 'not-a-uuid' }).success).toBe(false);
  });

  test('preserves advisory GUID validation and question normalization', () => {
    const requiredFields = { question: '  When should I plant?  ' };

    expectGuidField(askSchema, 'farm_id', requiredFields);
    expect(askSchema.parse(requiredFields)).toEqual({ question: 'When should I plant?' });
    expect(askSchema.safeParse({ question: '' }).success).toBe(false);
    expect(askSchema.safeParse({ ...requiredFields, language: 'fr' }).success).toBe(false);
  });

  test('preserves alert GUID validation, optional fields, and text trimming', () => {
    const requiredFields = { title: '  Notice  ', message: '  Stay alert  ' };

    expectGuidField(createAlertSchema, 'target_user_id', requiredFields);
    expect(createAlertSchema.parse(requiredFields)).toEqual({
      title: 'Notice',
      message: 'Stay alert',
    });
    expect(createAlertSchema.safeParse({ title: 'Notice' }).success).toBe(false);
  });

  test('preserves diagnosis GUID validation, optional fields, and pagination defaults', () => {
    const requiredFields = { crop: 'maize', symptoms: '  Yellow leaves  ' };

    expectGuidField(createDiagnosisSchema, 'farm_id', requiredFields);
    expect(createDiagnosisSchema.safeParse({ crop: 'maize' }).success).toBe(false);
    expect(createDiagnosisSchema.parse({
      farm_id: zeroUuid,
      crop: '',
      symptoms: '',
    })).toEqual({ farm_id: zeroUuid, crop: undefined, symptoms: undefined });
    expect(createDiagnosisSchema.parse({
      farm_id: zeroUuid,
      ...requiredFields,
    }).symptoms).toBe('Yellow leaves');

    expectGuidField(listDiagnosesSchema, 'farm_id');
    expect(listDiagnosesSchema.parse({})).toEqual({ page: 1, limit: 20 });
  });

  test('preserves recommendation GUID validation and crop constraints', () => {
    expectGuidField(cropRecsQuery, 'farm_id');
    expectGuidField(readinessQuery, 'farm_id', { crop: 'maize' });
    expect(cropRecsQuery.safeParse({}).success).toBe(false);
    expect(readinessQuery.safeParse({ farm_id: zeroUuid, crop: 'invalid' }).success).toBe(false);
  });

  test('preserves weather GUID validation requirements', () => {
    expectGuidField(weatherQuerySchema, 'farm_id');
    expect(weatherQuerySchema.safeParse({}).success).toBe(false);
  });

  test('preserves pagination defaults, numeric coercion, and integer acceptance', () => {
    expect(paginationSchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(paginationSchema.parse({ page: '2', limit: '10' })).toEqual({ page: 2, limit: 10 });
    expect(
      paginationSchema.parse({ page: '9007199254740992', limit: '100' }),
    ).toEqual({ page: 9007199254740992, limit: 100 });
    expect(paginationSchema.safeParse({ page: '1.5' }).success).toBe(false);
  });

  test('preserves phone normalization and registration defaults', () => {
    const parsed = registerSchema.parse({
      name: ' Test Farmer ',
      phone: '+265 99-123-4567',
      password: 'Password123!',
    });

    expect(parsed.phone).toBe('+265991234567');
    expect(parsed.name).toBe('Test Farmer');
    expect(parsed.role).toBe('farmer');
    expect(parsed.language).toBe('en');
  });

  test('keeps the validation error response envelope', () => {
    let validationError;
    try {
      idParamSchema.parse({ id: 'invalid' });
    } catch (error) {
      validationError = error;
    }

    const response = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    errorHandler(validationError, { id: 'request-id' }, response, jest.fn());

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid input',
        details: [expect.objectContaining({ field: 'id', issue: expect.any(String) })],
        request_id: 'request-id',
      },
    });
  });
});
