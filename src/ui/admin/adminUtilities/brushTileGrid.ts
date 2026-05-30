/**
 * Generic brush tile grid used by the Collision, Terrain, and Visuals tabs.
 */
export function createBrushTileGrid(
    items: Array<{
        label: string;
        description?: string;
        previewImage?: string;
        previewCrop?: {
            imagePath: string;
            sourceX: number;
            sourceY: number;
            sourceWidth: number;
            sourceHeight: number;
        };
        previewText?: string;
        previewStyle?: Partial<CSSStyleDeclaration>;
        active: boolean;
        onClick: () => void;
        onDragStart?: (event: DragEvent) => void;
        onDragEnd?: () => void;
        secondaryAction?: {
            label: string;
            onClick: () => void;
        };
    }>
): HTMLDivElement {
    const grid = document.createElement('div');
    Object.assign(grid.style, {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))',
        gap: '8px',
    });

    for (const item of items) {
        const button = document.createElement('button');
        button.type = 'button';
        Object.assign(button.style, {
            minHeight: '76px',
            padding: '10px 8px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '4px',
            borderRadius: '8px',
            border: item.active ? '1px solid rgba(56, 189, 248, 0.85)' : '1px solid rgba(148, 163, 184, 0.22)',
            background: item.active ? 'rgba(56, 189, 248, 0.16)' : 'rgba(15, 23, 42, 0.78)',
            color: item.active ? '#f8fafc' : '#cbd5e1',
            cursor: 'pointer',
            textAlign: 'center',
        });
        // Keep scroll position stable when selecting brushes in long panes.
        // Focusing buttons during click can trigger browser scroll adjustments.
        button.addEventListener('mousedown', (event) => {
            // Preserve drag initiation for draggable tiles (Visuals tab).
            if (!button.draggable) {
                event.preventDefault();
            }
        });
        button.addEventListener('click', item.onClick);
        if (item.onDragStart) {
            button.draggable = true;
            button.addEventListener('dragstart', item.onDragStart);
            if (item.onDragEnd) {
                button.addEventListener('dragend', item.onDragEnd);
            }
        }

        if (item.previewImage) {
            const preview = document.createElement('div');
            Object.assign(preview.style, {
                width: '100%',
                height: '44px',
                borderRadius: '6px',
                backgroundImage: `url(${item.previewImage})`,
                backgroundPosition: 'center',
                backgroundSize: 'cover',
                backgroundRepeat: 'no-repeat',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                boxShadow: item.active ? '0 0 0 1px rgba(255, 255, 255, 0.1) inset' : 'none',
            });
            if (item.previewStyle) {
                Object.assign(preview.style, item.previewStyle);
            }
            button.appendChild(preview);
        } else if (item.previewCrop) {
            const preview = document.createElement('canvas');
            preview.width = 88;
            preview.height = 44;
            Object.assign(preview.style, {
                width: '100%',
                height: '44px',
                borderRadius: '6px',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                boxShadow: item.active ? '0 0 0 1px rgba(255, 255, 255, 0.1) inset' : 'none',
            });
            const ctx = preview.getContext('2d');
            const image = new Image();
            image.onload = () => {
                if (!ctx) {
                    return;
                }
                ctx.imageSmoothingEnabled = false;
                ctx.clearRect(0, 0, preview.width, preview.height);
                const scale = Math.min(
                    preview.width / item.previewCrop!.sourceWidth,
                    preview.height / item.previewCrop!.sourceHeight,
                );
                const drawWidth = item.previewCrop!.sourceWidth * scale;
                const drawHeight = item.previewCrop!.sourceHeight * scale;
                const drawX = Math.round((preview.width - drawWidth) / 2);
                const drawY = Math.round((preview.height - drawHeight) / 2);
                ctx.drawImage(
                    image,
                    item.previewCrop!.sourceX,
                    item.previewCrop!.sourceY,
                    item.previewCrop!.sourceWidth,
                    item.previewCrop!.sourceHeight,
                    drawX,
                    drawY,
                    Math.round(drawWidth),
                    Math.round(drawHeight),
                );
            };
            image.src = item.previewCrop.imagePath;
            if (item.previewStyle) {
                Object.assign(preview.style, item.previewStyle);
            }
            button.appendChild(preview);
        } else if (item.previewText) {
            const preview = document.createElement('div');
            preview.textContent = item.previewText;
            Object.assign(preview.style, {
                width: '100%',
                height: '44px',
                borderRadius: '6px',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                boxShadow: item.active ? '0 0 0 1px rgba(255, 255, 255, 0.1) inset' : 'none',
            });
            if (item.previewStyle) {
                Object.assign(preview.style, item.previewStyle);
            }
            button.appendChild(preview);
        } else if (item.previewStyle) {
            const preview = document.createElement('div');
            Object.assign(preview.style, {
                width: '100%',
                height: '44px',
                borderRadius: '6px',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                boxShadow: item.active ? '0 0 0 1px rgba(255, 255, 255, 0.1) inset' : 'none',
            });
            Object.assign(preview.style, item.previewStyle);
            button.appendChild(preview);
        }

        const label = document.createElement('div');
        label.textContent = item.label;
        Object.assign(label.style, {
            fontSize: '13px',
            fontWeight: '600',
            lineHeight: '1.2',
        });
        button.appendChild(label);

        if (item.description) {
            const description = document.createElement('div');
            description.textContent = item.description;
            Object.assign(description.style, {
                fontSize: '11px',
                color: '#94a3b8',
                lineHeight: '1.2',
                wordBreak: 'break-word',
            });
            button.appendChild(description);
        }

        if (item.secondaryAction) {
            const actionButton = document.createElement('button');
            actionButton.type = 'button';
            actionButton.textContent = item.secondaryAction.label;
            Object.assign(actionButton.style, {
                marginTop: '4px',
                padding: '4px 8px',
                borderRadius: '6px',
                border: '1px solid rgba(248, 113, 113, 0.35)',
                background: 'rgba(127, 29, 29, 0.2)',
                color: '#fecaca',
                cursor: 'pointer',
                fontSize: '11px',
            });
            actionButton.addEventListener('click', (event) => {
                event.stopPropagation();
                item.secondaryAction?.onClick();
            });
            button.appendChild(actionButton);
        }

        grid.appendChild(button);
    }

    return grid;
}
