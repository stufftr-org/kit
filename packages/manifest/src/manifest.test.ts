/**
 * Unit tests for manifest validation and utilities
 */
import { describe, expect, it } from 'vitest';
import {
  fieldDescription,
  fieldLabel,
  findFieldById,
  getFieldsByKind,
  getRequiredFields,
  getUsedKinds,
  resolveManifest,
  validateManifest,
  validateNostrTarget,
  validatePostField,
  viewFieldOrder,
} from './manifest';
import {
  getActiveKinds,
  getDefaultPublishFormat,
  getManifestAvailableKinds,
  getFieldsByKind as getResolvedFieldsByKind,
} from './manifestMappings';
import type { NostrPostManifest, NostrTarget, PostField } from './types';

describe('validateNostrTarget', () => {
  it('should validate a valid content target', () => {
    const target: NostrTarget = {
      kind: 1,
      target: 'content',
    };
    const result = validateNostrTarget(target);
    expect(result.success).toBe(true);
  });

  it('should validate a valid tag target with tagName', () => {
    const target: NostrTarget = {
      kind: 1,
      target: 'tag',
      tagName: 't',
    };
    const result = validateNostrTarget(target);
    expect(result.success).toBe(true);
  });

  it('should reject tag target without tagName', () => {
    const target: NostrTarget = {
      kind: 1,
      target: 'tag',
    };
    const result = validateNostrTarget(target);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('MISSING_TAG_NAME');
    }
  });

  it('should reject invalid kind numbers', () => {
    const target: NostrTarget = {
      kind: -1,
      target: 'content',
    };
    const result = validateNostrTarget(target);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('INVALID_KIND');
    }
  });

  it('should reject kind numbers above 65535', () => {
    const target: NostrTarget = {
      kind: 70000,
      target: 'content',
    };
    const result = validateNostrTarget(target);
    expect(result.success).toBe(false);
  });

  it('should reject NaN kind numbers', () => {
    const target: NostrTarget = {
      kind: Number.NaN,
      target: 'content',
    };
    const result = validateNostrTarget(target);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('INVALID_KIND');
    }
  });

  it('should reject non-integer kind numbers', () => {
    const target: NostrTarget = {
      kind: 1.5,
      target: 'content',
    };
    const result = validateNostrTarget(target);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('INVALID_KIND');
    }
  });
});

describe('validatePostField', () => {
  it('should validate a complete valid field', () => {
    const field: PostField = {
      id: 'content',
      type: 'string',
      uiPlugin: 'textarea',
      mapTo: [{ kind: 1, target: 'content' }],
      required: true,
    };
    const result = validatePostField(field);
    expect(result.success).toBe(true);
  });

  it('should reject field without id', () => {
    const field = {
      id: '',
      type: 'string',
      uiPlugin: 'textarea',
      mapTo: [{ kind: 1, target: 'content' }],
    } as PostField;
    const result = validatePostField(field);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('MISSING_FIELD_ID');
    }
  });

  it('should reject field without uiPlugin', () => {
    const field = {
      id: 'test',
      type: 'string',
      uiPlugin: '',
      mapTo: [{ kind: 1, target: 'content' }],
    } as PostField;
    const result = validatePostField(field);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('MISSING_UI_PLUGIN');
    }
  });

  it('should reject enum type without options', () => {
    const field: PostField = {
      id: 'category',
      type: 'enum',
      uiPlugin: 'select',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'category' }],
    };
    const result = validatePostField(field);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('MISSING_ENUM_OPTIONS');
    }
  });

  it('should accept enum type with options', () => {
    const field: PostField = {
      id: 'category',
      type: 'enum',
      uiPlugin: 'select',
      input: { options: ['food', 'tech', 'art'] },
      mapTo: [{ kind: 1, target: 'tag', tagName: 'category' }],
    };
    const result = validatePostField(field);
    expect(result.success).toBe(true);
  });
});

describe('validateManifest', () => {
  it('should validate a complete valid manifest', () => {
    const manifest: NostrPostManifest = {
      id: 'test-manifest',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
          required: true,
        },
      ],
    };
    const result = validateManifest(manifest);
    expect(result.success).toBe(true);
  });

  it('should reject manifest without id', () => {
    const manifest = {
      id: '',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [],
    } as NostrPostManifest;
    const result = validateManifest(manifest);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.some((e) => e.code === 'MISSING_MANIFEST_ID')).toBe(true);
    }
  });

  it('should reject manifest without version', () => {
    const manifest = {
      id: 'test',
      version: '',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [],
    } as NostrPostManifest;
    const result = validateManifest(manifest);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.some((e) => e.code === 'MISSING_VERSION')).toBe(true);
    }
  });

  it('should allow manifest without publishFormats and derive kinds from mappings', () => {
    const manifest = {
      id: 'test',
      version: '1.0.0',
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
      ],
    } as NostrPostManifest;
    const result = validateManifest(manifest);
    expect(result.success).toBe(true);
  });

  it('should allow manifest with empty publishFormats and derive kinds from mappings', () => {
    const manifest: NostrPostManifest = {
      id: 'test',
      version: '1.0.0',
      publishFormats: [],
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
      ],
    };

    const result = validateManifest(manifest);
    expect(result.success).toBe(true);
  });

  it('should reject manifest without fields', () => {
    const manifest = {
      id: 'test',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [],
    } as NostrPostManifest;
    const result = validateManifest(manifest);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.some((e) => e.code === 'MISSING_FIELDS')).toBe(true);
    }
  });

  it('should reject manifest when fields is not an array', () => {
    const manifest = {
      id: 'test',
      version: '1.0.0',
      fields: undefined,
    } as unknown as NostrPostManifest;
    const result = validateManifest(manifest);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.some((e) => e.code === 'MISSING_FIELDS')).toBe(true);
      expect(result.error.some((e) => e.message === 'Manifest fields must be an array')).toBe(true);
    }
  });

  it('should reject publish formats with NaN kinds', () => {
    const manifest = {
      id: 'test',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [Number.NaN], default: true }],
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
      ],
    } as NostrPostManifest;
    const result = validateManifest(manifest);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.some((e) => e.field === 'publishFormats.0.kinds')).toBe(true);
      expect(result.error.some((e) => e.code === 'INVALID_KIND')).toBe(true);
    }
  });

  it('should reject publish formats with non-integer kinds', () => {
    const manifest = {
      id: 'test',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1.25], default: true }],
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
      ],
    } as NostrPostManifest;
    const result = validateManifest(manifest);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.some((e) => e.field === 'publishFormats.0.kinds')).toBe(true);
      expect(result.error.some((e) => e.code === 'INVALID_KIND')).toBe(true);
    }
  });

  it('should reject attachTo when target field does not exist', () => {
    const manifest: NostrPostManifest = {
      id: 'test-manifest',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [
        {
          id: 'title',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
          required: true,
        },
        {
          id: 'refs',
          type: 'string[]',
          uiPlugin: 'reference',
          attachTo: 'body',
          mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
        },
      ],
    };

    const result = validateManifest(manifest);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.some((e) => e.code === 'UNKNOWN_ATTACH_TARGET')).toBe(true);
    }
  });

  it('should reject attachTo when a field attaches to itself', () => {
    const manifest: NostrPostManifest = {
      id: 'test-manifest',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [
        {
          id: 'body',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
          required: true,
        },
        {
          id: 'tags',
          type: 'string[]',
          uiPlugin: 'hashtag',
          attachTo: 'tags',
          mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        },
      ],
    };

    const result = validateManifest(manifest);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.some((e) => e.code === 'INVALID_ATTACH_TARGET')).toBe(true);
    }
  });

  it('should detect duplicate field IDs', () => {
    const manifest: NostrPostManifest = {
      id: 'test',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        },
      ],
    };
    const result = validateManifest(manifest);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.some((e) => e.code === 'DUPLICATE_FIELD_ID')).toBe(true);
    }
  });

  it('should detect publish format kinds without field mappings', () => {
    const manifest: NostrPostManifest = {
      id: 'test',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1, 30078], default: true }],
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
      ],
    };
    const result = validateManifest(manifest);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.some((e) => e.code === 'UNUSED_PUBLISH_FORMAT_KIND')).toBe(true);
    }
  });

  it('should validate complex multi-kind manifest', () => {
    const manifest: NostrPostManifest = {
      id: 'restaurant-review',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1, 30078], default: true }],
      fields: [
        {
          id: 'review',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
          required: true,
        },
        {
          id: 'stars',
          type: 'number',
          uiPlugin: 'stars',
          input: { value: { schema: { minimum: 1, maximum: 5 } } },
          mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
          required: true,
        },
        {
          id: 'venue',
          type: 'geo[]',
          input: { value: { schema: { maxItems: 1 } } },
          uiPlugin: 'venue',
          mapTo: [{ kind: 30078, target: 'content', path: 'venue' }],
        },
      ],
      metadata: {
        name: 'Restaurant Review',
        description: 'A manifest for restaurant reviews',
      },
    };
    const result = validateManifest(manifest);
    expect(result.success).toBe(true);
  });

  it('should validate manifest using publishFormats only', () => {
    const manifest: NostrPostManifest = {
      id: 'format-test',
      version: '1.0.0',
      publishFormats: [
        { id: 'kind1', label: 'Public note', kinds: [1], default: true },
        { id: 'nip78', label: 'Structured only', kinds: [30078] },
      ],
      fields: [
        {
          id: 'review',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [
            { kind: 1, target: 'content' },
            { kind: 30078, target: 'content', path: 'review' },
          ],
        },
      ],
    };

    const result = validateManifest(manifest);
    expect(result.success).toBe(true);
  });
});

describe('getFieldsByKind', () => {
  const manifest: NostrPostManifest = {
    id: 'test',
    version: '1.0.0',
    publishFormats: [{ id: 'default', label: 'Default', kinds: [1, 30078], default: true }],
    fields: [
      {
        id: 'content',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
      },
      {
        id: 'hashtags',
        type: 'string[]',
        uiPlugin: 'hashtag',
        mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
      },
      {
        id: 'venue',
        type: 'geo[]',
        input: { value: { schema: { maxItems: 1 } } },
        uiPlugin: 'venue',
        mapTo: [{ kind: 30078, target: 'content', path: 'venue' }],
      },
    ],
  };

  it('should get fields for kind 1', () => {
    const fields = getFieldsByKind(manifest, 1);
    expect(fields).toHaveLength(2);
    expect(fields.map((f) => f.id)).toEqual(['content', 'hashtags']);
  });

  it('should get fields for kind 30078', () => {
    const fields = getFieldsByKind(manifest, 30078);
    expect(fields).toHaveLength(1);
    expect(fields[0].id).toBe('venue');
  });

  it('should return empty array for unused kind', () => {
    const fields = getFieldsByKind(manifest, 999);
    expect(fields).toHaveLength(0);
  });

  it('should resolve first-active fields to the selected kind only', () => {
    const formatManifest: NostrPostManifest = {
      id: 'formats',
      version: '1.0.0',
      publishFormats: [
        { id: 'kind1', label: 'Kind 1', kinds: [1], default: true },
        { id: 'nip78', label: 'NIP-78', kinds: [30078] },
      ],
      fields: [
        {
          id: 'review',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [
            { kind: 1, target: 'content' },
            { kind: 30078, target: 'content', path: 'review' },
          ],
        },
      ],
    };

    const fields = getResolvedFieldsByKind(
      formatManifest,
      30078,
      getActiveKinds(formatManifest, { selectedFormatId: 'nip78' })
    );
    expect(fields).toHaveLength(1);
    expect(fields[0]?.mapTo).toHaveLength(1);
    expect(fields[0]?.target.kind).toBe(30078);
  });

  it('should fall back to the default publish format when selectedFormatId is unknown', () => {
    const formatManifest: NostrPostManifest = {
      id: 'formats',
      version: '1.0.0',
      publishFormats: [
        { id: 'kind1', label: 'Kind 1', kinds: [1], default: true },
        { id: 'nip78', label: 'NIP-78', kinds: [30078] },
      ],
      fields: [
        {
          id: 'review',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [
            { kind: 1, target: 'content' },
            { kind: 30078, target: 'content', path: 'review' },
          ],
        },
      ],
    };

    expect(getActiveKinds(formatManifest, { selectedFormatId: 'missing-format' })).toEqual([1]);
  });
});

describe('getUsedKinds', () => {
  it('should return all unique kinds used in manifest', () => {
    const manifest: NostrPostManifest = {
      id: 'test',
      version: '1.0.0',
      fields: [
        {
          id: 'field1',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
        {
          id: 'field2',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        },
        {
          id: 'field3',
          type: 'geo[]',
          input: { value: { schema: { maxItems: 1 } } },
          uiPlugin: 'venue',
          mapTo: [{ kind: 30078, target: 'content' }],
        },
      ],
    };
    const kinds = getUsedKinds(manifest);
    expect(kinds).toEqual([1, 30078]);
  });

  it('should return sorted kinds', () => {
    const manifest: NostrPostManifest = {
      id: 'test',
      version: '1.0.0',
      fields: [
        {
          id: 'field1',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 30078, target: 'content' }],
        },
        {
          id: 'field2',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
        {
          id: 'field3',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 30023, target: 'content' }],
        },
      ],
    };
    const kinds = getUsedKinds(manifest);
    expect(kinds).toEqual([1, 30023, 30078]);
  });

  it('should expose default and available kinds from publish formats', () => {
    const manifest: NostrPostManifest = {
      id: 'formats',
      version: '1.0.0',
      publishFormats: [
        { id: 'kind1', label: 'Kind 1', kinds: [1], default: true },
        { id: 'hybrid', label: 'Hybrid', kinds: [1, 30078] },
      ],
      fields: [
        {
          id: 'review',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [
            { kind: 1, target: 'content' },
            { kind: 30078, target: 'content', path: 'review' },
          ],
        },
      ],
    };

    expect(getDefaultPublishFormat(manifest)?.id).toBe('kind1');
    expect(getManifestAvailableKinds(manifest)).toEqual([1, 30078]);
  });
});

describe('findFieldById', () => {
  const manifest: NostrPostManifest = {
    id: 'test',
    version: '1.0.0',
    publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
    fields: [
      {
        id: 'content',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
      },
      {
        id: 'rating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { minimum: 1, maximum: 5 } } },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
      },
    ],
  };

  it('should find existing field by ID', () => {
    const field = findFieldById(manifest, 'content');
    expect(field).toBeDefined();
    expect(field?.id).toBe('content');
  });

  it('should return undefined for non-existent field', () => {
    const field = findFieldById(manifest, 'nonexistent');
    expect(field).toBeUndefined();
  });
});

describe('getRequiredFields', () => {
  const manifest: NostrPostManifest = {
    id: 'test',
    version: '1.0.0',
    publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
    fields: [
      {
        id: 'content',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
        required: true,
      },
      {
        id: 'rating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { minimum: 1, maximum: 5 } } },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
        required: true,
      },
      {
        id: 'optional',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'optional' }],
        required: false,
      },
    ],
  };

  it('should return only required fields', () => {
    const required = getRequiredFields(manifest);
    expect(required).toHaveLength(2);
    expect(required.map((f) => f.id)).toEqual(['content', 'rating']);
  });

  it('should return empty array when no required fields', () => {
    const manifestNoRequired: NostrPostManifest = {
      ...manifest,
      fields: manifest.fields.map((f) => ({ ...f, required: false })),
    };
    const required = getRequiredFields(manifestNoRequired);
    expect(required).toHaveLength(0);
  });
});

describe('resolveManifest', () => {
  const parent: NostrPostManifest = {
    id: 'base-review',
    version: '1.0.0',
    publishFormats: [{ id: 'kind1', label: 'Note', kinds: [1], default: true }],
    fields: [
      {
        id: 'body',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
        required: true,
        metadata: { label: 'Review', placeholder: 'Write your review...' },
      },
      {
        id: 'rating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { minimum: 1, maximum: 5 } } },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
        required: true,
      },
    ],
    metadata: { name: 'Base Review', description: 'Generic review', author: 'alice' },
    linkManifest: true,
  };

  it('merges lists by id and inherits listType', () => {
    const withLists = {
      ...parent,
      lists: [
        { id: 'visited', label: 'Visited' },
        { id: 'want-to-go', label: 'Want to go' },
      ],
      listType: 'venue',
    };
    const child: NostrPostManifest = {
      id: 'venue-cs',
      version: '1.0.0',
      fields: [],
      lists: [
        { id: 'visited', label: 'Navštíveno' },
        { id: 'liked', label: 'Oblíbené' },
      ],
    };
    const resolved = resolveManifest(child, withLists);
    expect(resolved.lists?.map((l) => l.label)).toEqual(['Navštíveno', 'Want to go', 'Oblíbené']);
    expect(resolved.listType).toBe('venue');
  });

  it('should preserve child id and version', () => {
    const child: NostrPostManifest = {
      id: 'restaurant-review',
      version: '2.0.0',
      extends: 'base-review',
      fields: [],
    };
    const resolved = resolveManifest(child, parent);
    expect(resolved.id).toBe('restaurant-review');
    expect(resolved.version).toBe('2.0.0');
  });

  it('should not forward extends to the resolved manifest', () => {
    const child: NostrPostManifest = {
      id: 'restaurant-review',
      version: '1.0.0',
      extends: 'base-review',
      fields: [],
    };
    const resolved = resolveManifest(child, parent);
    expect(resolved.extends).toBeUndefined();
  });

  it('should preserve parent-only fields', () => {
    const child: NostrPostManifest = {
      id: 'restaurant-review',
      version: '1.0.0',
      extends: 'base-review',
      fields: [],
    };
    const resolved = resolveManifest(child, parent);
    expect(resolved.fields.map((f) => f.id)).toContain('body');
    expect(resolved.fields.map((f) => f.id)).toContain('rating');
  });

  it('should override parent field properties when child defines same id', () => {
    const child: NostrPostManifest = {
      id: 'restaurant-review',
      version: '1.0.0',
      extends: 'base-review',
      fields: [
        {
          id: 'rating',
          type: 'number',
          uiPlugin: 'stars',
          input: { value: { schema: { minimum: 1, maximum: 5 } } },
          mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
          required: false, // parent has required: true
        },
      ],
    };
    const resolved = resolveManifest(child, parent);
    const ratingField = resolved.fields.find((f) => f.id === 'rating');
    expect(ratingField?.required).toBe(false);
  });

  it('should append child-only fields after parent fields', () => {
    const child: NostrPostManifest = {
      id: 'restaurant-review',
      version: '1.0.0',
      extends: 'base-review',
      fields: [
        {
          id: 'cuisine',
          type: 'string[]',
          uiPlugin: 'hashtag',
          mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        },
      ],
    };
    const resolved = resolveManifest(child, parent);
    const ids = resolved.fields.map((f) => f.id);
    expect(ids).toEqual(['body', 'rating', 'cuisine']);
  });

  it('should shallow-merge field metadata so child patches individual keys', () => {
    const child: NostrPostManifest = {
      id: 'restaurant-review',
      version: '1.0.0',
      extends: 'base-review',
      fields: [
        {
          id: 'body',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
          required: true,
          metadata: { label: 'Restaurant Review' }, // only override label
        },
      ],
    };
    const resolved = resolveManifest(child, parent);
    const bodyField = resolved.fields.find((f) => f.id === 'body');
    // Child label wins
    expect(bodyField?.metadata?.label).toBe('Restaurant Review');
    // Parent placeholder is preserved
    expect(bodyField?.metadata?.placeholder).toBe('Write your review...');
  });

  it('should merge publishFormats: parent base + child overrides + child-only appended', () => {
    const child: NostrPostManifest = {
      id: 'restaurant-review',
      version: '1.0.0',
      extends: 'base-review',
      publishFormats: [
        { id: 'kind1', label: 'Public Note', kinds: [1], default: true }, // override label
        { id: 'nip78', label: 'Structured', kinds: [30078] }, // new format
      ],
      fields: [
        {
          id: 'body',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [
            { kind: 1, target: 'content' },
            { kind: 30078, target: 'content', path: 'body' },
          ],
          required: true,
        },
      ],
    };
    const resolved = resolveManifest(child, parent);
    expect(resolved.publishFormats).toHaveLength(2);
    const kind1 = resolved.publishFormats?.find((f) => f.id === 'kind1');
    expect(kind1?.label).toBe('Public Note'); // child label wins
    const nip78 = resolved.publishFormats?.find((f) => f.id === 'nip78');
    expect(nip78).toBeDefined();
  });

  it('should shallow-merge manifest-level metadata, child wins on conflicts', () => {
    const child: NostrPostManifest = {
      id: 'restaurant-review',
      version: '1.0.0',
      extends: 'base-review',
      fields: [],
      metadata: { name: 'Restaurant Review', description: 'For restaurants' },
    };
    const resolved = resolveManifest(child, parent);
    expect(resolved.metadata?.name).toBe('Restaurant Review'); // child wins
    expect(resolved.metadata?.description).toBe('For restaurants'); // child wins
    expect(resolved.metadata?.author).toBe('alice'); // parent preserved
  });

  it('should fall back to parent linkManifest when child does not set it', () => {
    const child: NostrPostManifest = {
      id: 'restaurant-review',
      version: '1.0.0',
      extends: 'base-review',
      fields: [],
      // linkManifest not set
    };
    const resolved = resolveManifest(child, parent);
    expect(resolved.linkManifest).toBe(true); // inherited from parent
  });

  it('should prefer child linkManifest over parent', () => {
    const child: NostrPostManifest = {
      id: 'restaurant-review',
      version: '1.0.0',
      extends: 'base-review',
      fields: [],
      linkManifest: false,
    };
    const resolved = resolveManifest(child, parent);
    expect(resolved.linkManifest).toBe(false);
  });

  it('resolved manifest should pass validateManifest', () => {
    const child: NostrPostManifest = {
      id: 'restaurant-review',
      version: '1.0.0',
      extends: 'base-review',
      fields: [
        {
          id: 'cuisine',
          type: 'string[]',
          uiPlugin: 'hashtag',
          mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        },
      ],
    };
    const resolved = resolveManifest(child, parent);
    const result = validateManifest(resolved);
    expect(result.success).toBe(true);
  });

  it('merges config objects like wikiConfig per key, and labelled lists by label', () => {
    const venue = {
      id: 'venue',
      version: '1',
      fields: [],
      wikiConfig: {
        titleTemplate: '{name} ({city})',
        dTagTemplate: '{name}-{city}-(venue)',
        links: [{ label: 'BTC Map', url: 'https://btcmap.org/merchant/{i:osm}' }],
        related: [{ label: 'Reviews', kinds: [1], manifest: 'venue-review' }],
      },
    } as unknown as NostrPostManifest;
    const beerVenue = {
      id: 'beer-venue',
      version: '1',
      extends: 'venue',
      fields: [],
      wikiConfig: {
        related: [
          { label: 'Reviews', kinds: [1, 30078], manifest: 'venue-review' },
          { label: 'Beer reviews', kinds: [1], manifest: 'beer-review' },
        ],
      },
    } as unknown as NostrPostManifest;
    const resolved = resolveManifest(beerVenue, venue) as unknown as { wikiConfig: unknown };
    expect(resolved.wikiConfig).toEqual({
      titleTemplate: '{name} ({city})',
      dTagTemplate: '{name}-{city}-(venue)',
      links: [{ label: 'BTC Map', url: 'https://btcmap.org/merchant/{i:osm}' }],
      related: [
        { label: 'Reviews', kinds: [1, 30078], manifest: 'venue-review' },
        { label: 'Beer reviews', kinds: [1], manifest: 'beer-review' },
      ],
    });
  });

  it('merges entries with an id by id, so a child can translate their labels', () => {
    const base = {
      id: 'venue',
      version: '1',
      fields: [],
      wikiConfig: {
        related: [
          { id: 'reviews', label: 'Reviews', kinds: [1] },
          { id: 'photos', label: 'Photos', kinds: [1], gallery: true },
        ],
      },
    } as unknown as NostrPostManifest;
    const czech = {
      id: 'venue-cs',
      version: '1',
      fields: [],
      wikiConfig: { related: [{ id: 'reviews', label: 'Recenze', kinds: [1] }] },
    } as unknown as NostrPostManifest;
    const resolved = resolveManifest(czech, base) as unknown as {
      wikiConfig: { related: { id: string; label: string }[] };
    };
    expect(resolved.wikiConfig.related.map((s) => [s.id, s.label])).toEqual([
      ['reviews', 'Recenze'],
      ['photos', 'Photos'],
    ]);
  });

  it("keeps the parent's config when the child has none, and the child's alone", () => {
    const withConfig = { id: 'p', version: '1', fields: [], wikiConfig: { titleTemplate: 'T' } };
    const plain = { id: 'c', version: '1', fields: [] };
    const fromParent = resolveManifest(
      plain as NostrPostManifest,
      withConfig as unknown as NostrPostManifest
    ) as unknown as { wikiConfig: unknown };
    expect(fromParent.wikiConfig).toEqual({ titleTemplate: 'T' });
    const fromChild = resolveManifest(
      withConfig as unknown as NostrPostManifest,
      plain as NostrPostManifest
    ) as unknown as { wikiConfig: unknown };
    expect(fromChild.wikiConfig).toEqual({ titleTemplate: 'T' });
  });
});

describe('field label and description', () => {
  const field = {
    id: 'abv',
    type: 'number' as const,
    uiPlugin: 'text',
    mapTo: [{ kind: 1, target: 'tag' as const, tagName: 'abv' }],
  };

  it('falls back to the id and ignores empty descriptions', () => {
    expect(fieldLabel(field)).toBe('abv');
    expect(fieldDescription(field)).toBeUndefined();
    expect(fieldDescription({ ...field, metadata: { description: '  ' } })).toBeUndefined();
  });

  it('reads metadata.label and metadata.description', () => {
    const described = { ...field, metadata: { label: 'ABV %', description: 'Alcohol by volume' } };
    expect(fieldLabel(described)).toBe('ABV %');
    expect(fieldDescription(described)).toBe('Alcohol by volume');
  });

  it('rejects a description that is not text', () => {
    const result = validatePostField({ ...field, metadata: { description: 42 as never } });
    expect(result.success).toBe(false);
  });
});

describe('viewFieldOrder', () => {
  const fields = ['review', 'rating', 'photos'].map((id) => ({
    id,
    type: 'string' as const,
    uiPlugin: 'text',
    mapTo: [{ kind: 1, target: 'content' as const }],
  }));

  it('follows the field order without viewOrder', () => {
    expect(viewFieldOrder({ id: 'm', version: '1', fields })).toEqual([
      'review',
      'rating',
      'photos',
    ]);
  });

  it('puts listed fields first, skipping unknown ids, then the rest in field order', () => {
    expect(
      viewFieldOrder({
        id: 'm',
        version: '1',
        fields,
        view: { order: ['rating', 'gone', 'rating'] },
      })
    ).toEqual(['rating', 'review', 'photos']);
  });
});
