const normalizeLabel = (value) => String(value || '')
  .trim()
  .toLowerCase()
  .replace(/[_-]+/g, ' ')
  .replace(/\s+/g, ' ');

const valueToText = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(valueToText).filter(Boolean).join(', ');
  if (typeof value === 'object') {
    return Object.entries(value)
      .map(([key, item]) => {
        const text = valueToText(item);
        return text ? `${key}: ${text}` : '';
      })
      .filter(Boolean)
      .join('; ');
  }
  return String(value).trim();
};

const isDescriptionLabel = (value) => {
  const label = normalizeLabel(value).replace(/[^a-z0-9]/g, '');
  return label.includes('description') || label === 'desc' || label.startsWith('desc');
};

const isCodeColumn = (column) =>
  `${normalizeLabel(column?.key)} ${normalizeLabel(column?.title)}`.includes('code');

const isComponentColumn = (column) => {
  if (isCodeColumn(column)) return false;
  const key = normalizeLabel(column?.key).replace(/[^a-z0-9]/g, '');
  const title = normalizeLabel(column?.title).replace(/[^a-z0-9]/g, '');
  return key.includes('component')
    || key.includes('partname')
    || title.includes('component')
    || title.includes('partname')
    || title === 'part';
};

const isProcessColumn = (column) => {
  const key = normalizeLabel(column?.key).replace(/[^a-z0-9]/g, '');
  const title = normalizeLabel(column?.title).replace(/[^a-z0-9]/g, '');
  return key.includes('process') || key === 'operation' || key === 'step'
    || title.includes('process') || title === 'operation' || title === 'step';
};

const isPrintingCosmeticsSection = (section) => {
  const type = normalizeLabel(section?.sectionType);
  const title = normalizeLabel(section?.title).replace(/[^a-z0-9]/g, '');
  return type === 'printing'
    || title === 'printing'
    || title.includes('printingcosmetics')
    || title.includes('printingandcosmetics');
};

const widthValue = (column) => {
  const sourceWidth = Number(column?.sourceWidth);
  if (Number.isFinite(sourceWidth) && sourceWidth > 0) return sourceWidth;
  const width = String(column?.width || '').trim();
  const parsed = Number.parseFloat(width);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const sourceWidthSum = (columns) =>
  columns.reduce((total, column) => {
    const sourceWidth = Number(column?.sourceWidth);
    return total + (Number.isFinite(sourceWidth) && sourceWidth > 0 ? sourceWidth : 0);
  }, 0);

const combinedWidth = (columns, fallback) => {
  const sourceWidths = sourceWidthSum(columns);
  if (sourceWidths > 0) return sourceWidths;
  const width = columns.reduce((total, column) => total + widthValue(column), 0);
  return width > 0 ? width : fallback;
};

const widthPercent = (weight, total) => `${Math.round((weight / total) * 10000) / 100}%`;

export function isMaterialsSpecificationSection(section) {
  const type = normalizeLabel(section?.sectionType);
  const title = normalizeLabel(section?.title).replace(/[^a-z0-9 ]/g, '').trim();
  return type === 'material' || type === 'materials'
    || title === 'materials specification'
    || title === 'material specification';
}

export function isProcessSpecificationSection(section) {
  const type = normalizeLabel(section?.sectionType);
  const title = normalizeLabel(section?.title).replace(/[^a-z0-9 ]/g, '').trim();
  return type === 'process'
    || title === 'process specification'
    || title === 'process specifications';
}

const appendUnique = (values, value) => {
  const text = valueToText(value);
  if (!text) return;
  const normalized = text.toLowerCase();
  if (!values.some((existing) => existing.normalized === normalized)) {
    values.push({ text, normalized });
  }
};

const readColumnValue = (row, column) => {
  const key = typeof column?.key === 'string' ? column.key : '';
  const directValue = key ? valueToText(row?.[key]) : '';
  if (directValue) return directValue;

  const customFields = row?.customFields;
  if (!customFields || typeof customFields !== 'object') return '';
  const title = valueToText(column?.title);
  return valueToText(customFields[title] ?? customFields[key]);
};

const rowAliasValues = (row, aliases) =>
  Object.entries(row || {})
    .filter(([key]) => aliases.has(normalizeLabel(key).replace(/[^a-z0-9]/g, '')))
    .map(([, value]) => value);

const valueSegments = (value) =>
  valueToText(value).split(/\s*;\s*/).map((part) => part.trim().toLowerCase()).filter(Boolean);

export function normalizeMaterialsSpecificationSection(section) {
  if (!isMaterialsSpecificationSection(section)) return section;

  const columns = Array.isArray(section.columns) ? section.columns : [];
  const componentColumns = columns.filter(isComponentColumn);
  const codeColumns = columns.filter(isCodeColumn);
  const descriptionColumns = columns.filter(
    (column) => !isComponentColumn(column) && !isCodeColumn(column),
  );
  const componentAliases = new Set(['component', 'components', 'part', 'partname', 'componentname', 'materialname']);
  const codeAliases = new Set(['code', 'materialcode', 'itemcode', 'partcode', 'articlecode']);
  const reservedKeys = new Set([
    'id',
    'isgroupheader',
    'grouptitle',
    'srno',
    'highlight',
    'customfields',
    'sourcerowindex',
    'sourceheight',
    'sourcespacerbeforeheight',
    'sourcecellstyles',
    'sourcestyle',
  ]);
  const componentKeys = new Set(componentAliases);
  const codeKeys = new Set(codeAliases);
  columns.forEach((column) => {
    if (isComponentColumn(column) && typeof column.key === 'string') {
      componentKeys.add(normalizeLabel(column.key).replace(/[^a-z0-9]/g, ''));
    }
    if (isCodeColumn(column) && typeof column.key === 'string') {
      codeKeys.add(normalizeLabel(column.key).replace(/[^a-z0-9]/g, ''));
    }
  });

  const rows = (Array.isArray(section.rows) ? section.rows : []).map((row) => {
    if (!row || row.isGroupHeader) return row;

    const componentValues = [];
    componentColumns.forEach((column) => appendUnique(componentValues, readColumnValue(row, column)));
    rowAliasValues(row, componentAliases).forEach((value) => appendUnique(componentValues, value));

    const codeValues = [];
    codeColumns.forEach((column) => appendUnique(codeValues, readColumnValue(row, column)));
    rowAliasValues(row, codeAliases).forEach((value) => appendUnique(codeValues, value));

    const descriptionValues = [];
    const addDescription = (rawValue, label, isDescription) => {
      const value = valueToText(rawValue);
      if (!value) return;
      const formatted = isDescription ? value : `${label}: ${value}`;
      const existingParts = new Set(descriptionValues.flatMap(({ text }) => valueSegments(text)));
      if (existingParts.has(value.toLowerCase()) || existingParts.has(formatted.toLowerCase())) return;
      appendUnique(descriptionValues, formatted);
    };
    const descriptionValueColumns = descriptionColumns.filter(
      (column) => isDescriptionLabel(column?.title) || isDescriptionLabel(column?.key),
    );
    descriptionValueColumns.forEach((column) => {
      addDescription(readColumnValue(row, column), '', true);
    });
    addDescription(row.description, '', true);

    descriptionColumns
      .filter((column) => !descriptionValueColumns.includes(column))
      .forEach((column, index) => {
        const title = valueToText(column?.title);
        const key = valueToText(column?.key);
        addDescription(
          readColumnValue(row, column),
          title || key || `Additional detail ${index + 1}`,
          false,
        );
      });

    const includedKeys = new Set(columns.map((column) => normalizeLabel(column?.key)));
    Object.entries(row)
      .filter(([key]) => {
        const normalizedKey = normalizeLabel(key).replace(/[^a-z0-9]/g, '');
        return !reservedKeys.has(normalizedKey)
          && !componentKeys.has(normalizedKey)
          && !codeKeys.has(normalizedKey)
          && !includedKeys.has(normalizeLabel(key));
      })
      .forEach(([key, value]) => {
        const label = key.replace(/[_-]+/g, ' ').trim() || 'Additional detail';
        addDescription(value, label, isDescriptionLabel(key));
      });

    const customFields = row.customFields;
    if (customFields && typeof customFields === 'object') {
      Object.entries(customFields).forEach(([key, value]) => {
        const normalizedKey = normalizeLabel(key).replace(/[^a-z0-9]/g, '');
        if (componentKeys.has(normalizedKey)) {
          appendUnique(componentValues, value);
        } else if (codeKeys.has(normalizedKey)) {
          appendUnique(codeValues, value);
        } else {
          const label = key.trim() || 'Additional detail';
          addDescription(value, label, isDescriptionLabel(key));
        }
      });
    }

    return {
      ...row,
      partName: componentValues.map(({ text }) => text).join('; '),
      code: codeValues.map(({ text }) => text).join('; '),
      description: descriptionValues.map(({ text }) => text).join('; '),
      sourceCellStyles: {
        ...(row.sourceCellStyles && typeof row.sourceCellStyles === 'object' ? row.sourceCellStyles : {}),
        ...(componentColumns[0]?.key && row.sourceCellStyles?.[componentColumns[0].key]
          ? { partName: row.sourceCellStyles[componentColumns[0].key] }
          : {}),
        ...(codeColumns[0]?.key && row.sourceCellStyles?.[codeColumns[0].key]
          ? { code: row.sourceCellStyles[codeColumns[0].key] }
          : {}),
        ...((descriptionValueColumns[0] || descriptionColumns[0])?.key
          && row.sourceCellStyles?.[(descriptionValueColumns[0] || descriptionColumns[0]).key]
          ? {
              description: row.sourceCellStyles[(descriptionValueColumns[0] || descriptionColumns[0]).key],
            }
          : {}),
      },
    };
  });

  const componentWidth = combinedWidth(componentColumns, 20);
  const codeWidth = combinedWidth(codeColumns, 20);
  const descriptionWidth = combinedWidth(descriptionColumns, 60);
  const totalWidth = componentWidth + codeWidth + descriptionWidth;
  const firstColumn = (predicate) => columns.find(predicate);
  return {
    ...section,
    sectionType: ['material', 'materials'].includes(normalizeLabel(section.sectionType))
      ? section.sectionType
      : 'material',
    columns: [
      {
        id: firstColumn(isComponentColumn)?.id || `${section.id || 'materials'}-components`,
        key: 'partName',
        title: 'COMPONENTS',
        width: widthPercent(componentWidth, totalWidth),
        ...(sourceWidthSum(componentColumns) > 0 ? { sourceWidth: sourceWidthSum(componentColumns) } : {}),
        ...(firstColumn(isComponentColumn)?.sourceStyle ? { sourceStyle: firstColumn(isComponentColumn).sourceStyle } : {}),
        type: 'autocomplete_part',
      },
      {
        id: firstColumn(isCodeColumn)?.id || `${section.id || 'materials'}-code`,
        key: 'code',
        title: 'CODE',
        width: widthPercent(codeWidth, totalWidth),
        ...(sourceWidthSum(codeColumns) > 0 ? { sourceWidth: sourceWidthSum(codeColumns) } : {}),
        ...(firstColumn(isCodeColumn)?.sourceStyle ? { sourceStyle: firstColumn(isCodeColumn).sourceStyle } : {}),
        type: 'autocomplete_material',
      },
      {
        id: columns.find((column) => isDescriptionLabel(column?.title) || isDescriptionLabel(column?.key))?.id
          || `${section.id || 'materials'}-description`,
        key: 'description',
        title: 'DESCRIPTION',
        width: widthPercent(descriptionWidth, totalWidth),
        ...(sourceWidthSum(descriptionColumns) > 0
          ? { sourceWidth: sourceWidthSum(descriptionColumns) }
          : {}),
        ...((descriptionColumns[0]?.sourceStyle)
          ? { sourceStyle: descriptionColumns[0].sourceStyle }
          : {}),
        type: 'text',
      },
    ],
    rows,
  };
}

export function normalizeProcessSpecificationSection(section) {
  if (!isProcessSpecificationSection(section) || isMaterialsSpecificationSection(section)) return section;

  const columns = Array.isArray(section.columns) ? section.columns : [];
  const processColumns = columns.filter(isProcessColumn);
  const descriptionColumns = columns.filter((column) => !isProcessColumn(column));
  const processAliases = new Set(['process', 'processname', 'operation', 'step']);
  const reservedKeys = new Set([
    'id',
    'isgroupheader',
    'grouptitle',
    'srno',
    'highlight',
    'customfields',
    'sourcecellstyles',
    'sourceheight',
    'sourcerowindex',
    'sourcespacerbeforeheight',
    'sourcestyle',
  ]);
  const processKeys = new Set(processAliases);
  processColumns.forEach((column) => {
    if (typeof column.key === 'string') {
      processKeys.add(normalizeLabel(column.key).replace(/[^a-z0-9]/g, ''));
    }
  });

  const rows = (Array.isArray(section.rows) ? section.rows : []).map((row) => {
    if (!row || row.isGroupHeader) return row;

    const processValues = [];
    processColumns.forEach((column) => appendUnique(processValues, readColumnValue(row, column)));
    rowAliasValues(row, processAliases).forEach((value) => appendUnique(processValues, value));

    const descriptionValues = [];
    const addDescription = (rawValue, label, isDescription) => {
      const value = valueToText(rawValue);
      if (!value) return;
      const formatted = isDescription ? value : `${label}: ${value}`;
      const existingParts = new Set(descriptionValues.flatMap(({ text }) => valueSegments(text)));
      if (existingParts.has(value.toLowerCase()) || existingParts.has(formatted.toLowerCase())) return;
      appendUnique(descriptionValues, formatted);
    };

    const descriptionValueColumns = descriptionColumns.filter(
      (column) => isDescriptionLabel(column?.title) || isDescriptionLabel(column?.key),
    );
    descriptionValueColumns.forEach((column) => {
      addDescription(readColumnValue(row, column), '', true);
    });
    addDescription(row.description, '', true);

    descriptionColumns
      .filter((column) => !descriptionValueColumns.includes(column))
      .forEach((column, index) => {
        const label = valueToText(column?.title) || valueToText(column?.key) || `Additional detail ${index + 1}`;
        addDescription(readColumnValue(row, column), label, false);
      });

    const includedKeys = new Set(columns.map((column) => normalizeLabel(column?.key)));
    Object.entries(row)
      .filter(([key]) => {
        const normalizedKey = normalizeLabel(key).replace(/[^a-z0-9]/g, '');
        return !reservedKeys.has(normalizedKey)
          && !processKeys.has(normalizedKey)
          && !includedKeys.has(normalizeLabel(key));
      })
      .forEach(([key, value]) => {
        const label = key.replace(/[_-]+/g, ' ').trim() || 'Additional detail';
        addDescription(value, label, isDescriptionLabel(key));
      });

    const customFields = row.customFields;
    if (customFields && typeof customFields === 'object') {
      Object.entries(customFields).forEach(([key, value]) => {
        const normalizedKey = normalizeLabel(key).replace(/[^a-z0-9]/g, '');
        if (processKeys.has(normalizedKey)) {
          appendUnique(processValues, value);
        } else {
          addDescription(value, key.trim() || 'Additional detail', isDescriptionLabel(key));
        }
      });
    }

    return {
      ...row,
      processName: processValues.map(({ text }) => text).join('; '),
      description: descriptionValues.map(({ text }) => text).join('; '),
      sourceCellStyles: {
        ...(row.sourceCellStyles && typeof row.sourceCellStyles === 'object' ? row.sourceCellStyles : {}),
        ...(processColumns[0]?.key && row.sourceCellStyles?.[processColumns[0].key]
          ? { processName: row.sourceCellStyles[processColumns[0].key] }
          : {}),
        ...((descriptionValueColumns[0] || descriptionColumns[0])?.key
          && row.sourceCellStyles?.[(descriptionValueColumns[0] || descriptionColumns[0]).key]
          ? {
              description: row.sourceCellStyles[(descriptionValueColumns[0] || descriptionColumns[0]).key],
            }
          : {}),
      },
    };
  });

  const processWidth = combinedWidth(processColumns, 35);
  const descriptionWidth = combinedWidth(descriptionColumns, 65);
  const totalWidth = processWidth + descriptionWidth;
  return {
    ...section,
    sectionType: 'process',
    columns: [
      {
        id: processColumns[0]?.id || `${section.id || 'process'}-process`,
        key: 'processName',
        title: 'PROCESS',
        width: widthPercent(processWidth, totalWidth),
        ...(sourceWidthSum(processColumns) > 0 ? { sourceWidth: sourceWidthSum(processColumns) } : {}),
        ...(processColumns[0]?.sourceStyle ? { sourceStyle: processColumns[0].sourceStyle } : {}),
        type: 'process',
      },
      {
        id: descriptionColumns[0]?.id || `${section.id || 'process'}-description`,
        key: 'description',
        title: 'DESCRIPTION',
        width: widthPercent(descriptionWidth, totalWidth),
        ...(sourceWidthSum(descriptionColumns) > 0
          ? { sourceWidth: sourceWidthSum(descriptionColumns) }
          : {}),
        ...(descriptionColumns[0]?.sourceStyle ? { sourceStyle: descriptionColumns[0].sourceStyle } : {}),
        type: 'text',
      },
    ],
    rows,
  };
}

export function normalizeTdsDocumentMaterials(document) {
  if (!document || typeof document !== 'object') return document;

  const sections = Array.isArray(document.sections)
    ? document.sections
      .filter((section) => !isPrintingCosmeticsSection(section))
      .map((section) => section?.sourceCellMapping === 'exact-excel'
        ? section
        : normalizeProcessSpecificationSection(normalizeMaterialsSpecificationSection(section)))
    : document.sections;
  const workbookSheets = Array.isArray(document.workbookSheets)
    ? document.workbookSheets.map(normalizeTdsDocumentMaterials)
    : document.workbookSheets;

  return {
    ...document,
    ...(Array.isArray(sections) ? { sections } : {}),
    ...(Array.isArray(workbookSheets) ? { workbookSheets } : {}),
  };
}
