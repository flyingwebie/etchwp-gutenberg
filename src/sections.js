// Scope edits to saved Gutenberg instances. Etch also renders the children
// of a component definition in Gutenberg, sometimes once per loop result.
export function contentBlocks(blocks, result = []) {
    for (const block of blocks) {
        if (block.name === 'etch/component' || block.name === 'etch/loop') {
            result.push(block);
            if (block.name === 'etch/component') continue;
        }
        if (block.innerBlocks?.length) contentBlocks(block.innerBlocks, result);
    }
    return result;
}

export function sectionBlocks(store, clientId) {
    // Gutenberg returns parents from the outermost to the innermost. A
    // generated child belongs to the first saved component on that path.
    let owner = clientId;
    let loop;
    for (const id of store.getBlockParents(clientId)) {
        const name = store.getBlockName(id);
        if (name === 'etch/component') {
            owner = id;
            break;
        }
        if (name === 'etch/loop') loop = id;
    }
    const block = store.getBlock(owner);
    if (!block) return [];
    const targets = contentBlocks([block]);
    // A card repeated by a loop edits one template. Offer the containing
    // loop as well, without including neighbouring cards or other sections.
    if (loop && block.name !== 'etch/loop') {
        const parent = store.getBlock(loop);
        if (parent) targets.unshift(parent);
    }
    return targets;
}
