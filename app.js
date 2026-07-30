/**
 * Goodpack PO PDF Parser & Data History Logic (Visual Filtering & Double-Header Version)
 * Maps clean and handling items to dedicated, separate columns on the same row.
 * Handles PDF.js text coordinate extraction, LocalStorage persistence, and SheetJS Excel Export.
 * Features San Pedro and Abidjan geographic depot filtering.
 */

// Application State
let historyDb = [];
let currentEditId = null;
let selectedDepotFilter = 'all'; // 'all', 'abidjan', 'sanpedro'

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    // Initialize Lucide Icons
    if (window.lucide) {
        lucide.createIcons();
    }

    // Load history from localStorage
    loadHistoryFromStorage();

    // Bypass PDF.js Worker CORS issue using inline Blob
    try {
        if (window.pdfjsLib) {
            const workerCode = `importScripts('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js');`;
            const blob = new Blob([workerCode], { type: 'application/javascript' });
            pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
        }
    } catch (e) {
        console.warn("Failed to initialize PDF.js worker via Blob URL, falling back.", e);
    }

    // Setup Event Listeners
    setupDropzone();
    setupButtons();
    setupModal();
    setupSearch();

    // Render Database & Statistics
    renderApp();
});

// Load data from Local Storage
function loadHistoryFromStorage() {
    try {
        const stored = localStorage.getItem('goodpack_history_split');
        if (stored) {
            historyDb = JSON.parse(stored);
        } else {
            historyDb = [];
        }
    } catch (e) {
        console.error("Failed to load local storage data:", e);
        historyDb = [];
    }
}

// Save data to Local Storage
function saveHistoryToStorage() {
    try {
        localStorage.setItem('goodpack_history_split', JSON.stringify(historyDb));
    } catch (e) {
        console.error("Failed to save to local storage:", e);
        showToast("Erreur d'enregistrement local", "error");
    }
}

// Calculate Stats and Render Table
function renderApp() {
    // Render Stats
    const totalPOs = historyDb.length;
    const totalLines = historyDb.length;
    
    const totalQty = historyDb.reduce((sum, item) => {
        return sum + (parseInt(item.cleanQty) || 0) + (parseInt(item.handlingQty) || 0);
    }, 0);

    const totalAmount = historyDb.reduce((sum, item) => {
        return sum + (parseFloat(item.cleanNetAmount) || 0) + (parseFloat(item.handlingNetAmount) || 0);
    }, 0);

    document.getElementById('stat-total-pos').textContent = totalPOs;
    document.getElementById('stat-total-lines').textContent = totalLines;
    document.getElementById('stat-total-qty').textContent = totalQty;
    document.getElementById('stat-total-amount').textContent = totalAmount.toLocaleString('fr-FR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

    // Render Table Rows
    const tbody = document.getElementById('table-body');
    tbody.innerHTML = '';

    const searchQuery = document.getElementById('search-db').value.toLowerCase().trim();

    // Filter database based on search query and depot filter
    const filteredDb = historyDb.filter(item => {
        // Search query match
        const matchesSearch = !searchQuery || (
            item.itr.toString().toLowerCase().includes(searchQuery) ||
            item.po.toString().toLowerCase().includes(searchQuery) ||
            item.date.toLowerCase().includes(searchQuery) ||
            item.from.toLowerCase().includes(searchQuery) ||
            item.pickup.toLowerCase().includes(searchQuery) ||
            item.delivery.toLowerCase().includes(searchQuery)
        );
        
        // Depot filter match
        let matchesDepot = true;
        const pickupLower = item.pickup.toLowerCase();
        if (selectedDepotFilter === 'abidjan') {
            matchesDepot = pickupLower.includes('abidjan');
        } else if (selectedDepotFilter === 'sanpedro') {
            matchesDepot = pickupLower.includes('san pedro') || pickupLower.includes('sanpedro');
        }
        
        return matchesSearch && matchesDepot;
    });

    if (filteredDb.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="16">
                    <div class="empty-state">
                        <i data-lucide="inbox" class="empty-state-icon"></i>
                        <h3>Aucune donnée disponible</h3>
                        <p>${searchQuery || selectedDepotFilter !== 'all' ? 'Aucun résultat ne correspond à vos filtres.' : 'Importez un document PDF ou cliquez sur le bouton d\'exemple pour commencer.'}</p>
                        ${!searchQuery && selectedDepotFilter === 'all' ? '<button class="empty-state-btn" onclick="loadSampleData()">Charger les données d\'exemple</button>' : ''}
                    </div>
                </td>
            </tr>
        `;
        if (window.lucide) {
            lucide.createIcons();
        }
        return;
    }

    filteredDb.forEach((item) => {
        // Header Row
        const trHeader = document.createElement('tr');
        trHeader.className = 'accordion-header-tr';
        trHeader.id = `header-${item.id}`;
        
        // Calculate Total PO Value dynamically
        const totalPoVal = (parseFloat(item.cleanNetAmount) || 0.0) + (parseFloat(item.handlingNetAmount) || 0.0);

        // Format short addresses for visual preview in the table cells
        const shortPickup = item.pickup.replace(/\n/g, ' ').substring(0, 24) + (item.pickup.length > 24 ? '...' : '');
        const shortDelivery = item.delivery.replace(/\n/g, ' ').substring(0, 24) + (item.delivery.length > 24 ? '...' : '');

        trHeader.innerHTML = `
            <td>
                <i data-lucide="chevron-right" class="accordion-chevron" id="chevron-${item.id}" style="width: 14px; height: 14px; vertical-align: middle; transition: transform 0.2s; margin-right: 6px;"></i>
                <strong>${item.itr}</strong>
            </td>
            <td>${item.po}</td>
            <td>${item.date}</td>
            <td>${item.from}</td>
            <td class="cell-expandable" title="${item.pickup.replace(/\n/g, ' ')}">${shortPickup}</td>
            <td class="cell-expandable" title="${item.delivery.replace(/\n/g, ' ')}">${shortDelivery}</td>
            
            <!-- Clean Blended (Qty, Price, Net Amount) -->
            <td style="background-color: #f7fafc;">${item.cleanQty || 0}</td>
            <td style="background-color: #f7fafc;">${parseFloat(item.cleanPrice || 0).toFixed(3)}</td>
            <td style="background-color: #f7fafc; font-weight: 500;">${parseFloat(item.cleanNetAmount || 0).toFixed(2)} €</td>
            
            <!-- Handling (Qty, Price, Net Amount) -->
            <td style="background-color: #fcfdfd;">${item.handlingQty || 0}</td>
            <td style="background-color: #fcfdfd;">${parseFloat(item.handlingPrice || 0).toFixed(3)}</td>
            <td style="background-color: #fcfdfd; font-weight: 500;">${parseFloat(item.handlingNetAmount || 0).toFixed(2)} €</td>
            
            <!-- Total PO Amount -->
            <td style="background-color: #f3fcf7;"><strong>${totalPoVal.toFixed(2)} €</strong></td>
            
            <td>
                <div class="row-actions" style="justify-content: center;" onclick="event.stopPropagation();">
                    ${item.hasPdf ? `
                    <button class="table-icon-btn view-pdf" onclick="viewPOPDF('${item.itr}')" title="Voir le PDF original" style="color: #0284c7;">
                        <i data-lucide="file-text" style="width: 15px; height: 15px;"></i>
                    </button>
                    ` : ''}
                    <button class="table-icon-btn edit" onclick="openEditModal('${item.id}')" title="Modifier">
                        <i data-lucide="edit-3" style="width: 15px; height: 15px;"></i>
                    </button>
                    <button class="table-icon-btn delete" onclick="deleteRow('${item.id}')" title="Supprimer">
                        <i data-lucide="trash-2" style="width: 15px; height: 15px;"></i>
                    </button>
                </div>
            </td>
        `;
        
        // Detail Row
        const trDetail = document.createElement('tr');
        trDetail.className = 'accordion-detail-tr';
        trDetail.id = `detail-${item.id}`;
        
        trDetail.innerHTML = `
            <td colspan="14" style="padding: 0; background-color: var(--primary-light);">
                <div class="accordion-detail-content">
                    <div class="detail-card">
                        <h4><i data-lucide="map-pin" style="width: 14px; height: 14px; color: var(--accent);"></i> Adresse d'enlèvement (Pickup)</h4>
                        <p style="white-space: pre-line;">${item.pickup}</p>
                    </div>
                    <div class="detail-card">
                        <h4><i data-lucide="truck" style="width: 14px; height: 14px; color: var(--primary);"></i> Adresse de livraison (Delivery)</h4>
                        <p style="white-space: pre-line;">${item.delivery}</p>
                    </div>
                    <div class="detail-card">
                        <h4><i data-lucide="info" style="width: 14px; height: 14px; color: var(--warning);"></i> Détail des prestations</h4>
                        <p style="font-size: 12px; margin-bottom: 8px;">
                            <strong>Nettoyage (Clean Blended) :</strong><br>
                            ${item.cleanDesc}<br>
                            <em>Tarif : ${item.cleanQty} x ${parseFloat(item.cleanPrice).toFixed(3)} = ${parseFloat(item.cleanNetAmount).toFixed(2)} €</em>
                        </p>
                        <p style="font-size: 12px; border-top: 1px solid var(--border-color); padding-top: 8px;">
                            <strong>Manutention (Handling) :</strong><br>
                            ${item.handlingDesc}<br>
                            <em>Tarif : ${item.handlingQty} x ${parseFloat(item.handlingPrice).toFixed(3)} = ${parseFloat(item.handlingNetAmount).toFixed(2)} €</em>
                        </p>
                    </div>
                </div>
            </td>
        `;
        
        tbody.appendChild(trHeader);
        tbody.appendChild(trDetail);
        
        // Toggle Accordion Click Event
        trHeader.addEventListener('click', () => {
            const detailRow = document.getElementById(`detail-${item.id}`);
            const chevron = document.getElementById(`chevron-${item.id}`);
            const isActive = detailRow.classList.contains('active');
            
            // Close other accordions
            document.querySelectorAll('.accordion-detail-tr').forEach(r => {
                if (r.id !== `detail-${item.id}`) r.classList.remove('active');
            });
            document.querySelectorAll('.accordion-chevron').forEach(c => {
                if (c.id !== `chevron-${item.id}`) c.style.transform = 'rotate(0deg)';
            });
            
            // Toggle current
            if (isActive) {
                detailRow.classList.remove('active');
                chevron.style.transform = 'rotate(0deg)';
            } else {
                detailRow.classList.add('active');
                chevron.style.transform = 'rotate(90deg)';
            }
        });
    });

    if (window.lucide) {
        lucide.createIcons();
    }
}

// Drag & Drop Setup
function setupDropzone() {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('file-input');

    dropzone.addEventListener('click', () => fileInput.click());

    dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
    });

    dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('dragover');
    });

    dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleUploadedFiles(files);
        }
    });

    fileInput.addEventListener('change', () => {
        if (fileInput.files.length > 0) {
            handleUploadedFiles(fileInput.files);
        }
    });
}

// Process Uploaded Files
async function handleUploadedFiles(files) {
    showLoading(true, `Lecture de ${files.length} fichier(s) en cours...`);
    let loadedCount = 0;
    let failedCount = 0;

    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.name.toLowerCase().substring(file.name.length - 4) !== '.pdf') {
            failedCount++;
            continue;
        }

        try {
            const arrayBuffer = await readFileAsArrayBuffer(file);
            const aggregatedRow = await parseGoodpackPDF(arrayBuffer);
            
            if (aggregatedRow && aggregatedRow.length > 0) {
                const parsedItr = aggregatedRow[0].itr;
                const isDuplicate = historyDb.some(item => item.itr === parsedItr);
                
                if (isDuplicate) {
                    showToast(`ITR N° ${parsedItr} ignoré (déjà importé dans l'historique).`, "error");
                    failedCount++;
                } else {
                    aggregatedRow[0].hasPdf = true;
                    historyDb = [...historyDb, ...aggregatedRow];
                    
                    // Save Blob to IndexedDB
                    const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
                    savePdfBlob(parsedItr, file.name, blob);
                    
                    loadedCount++;
                }
            } else {
                failedCount++;
            }
        } catch (err) {
            console.error("Error reading/parsing file:", file.name, err);
            failedCount++;
        }
    }

    saveHistoryToStorage();
    renderApp();
    showLoading(false);

    if (loadedCount > 0) {
        showToast(`${loadedCount} document(s) PDF importés avec succès !`, "success");
    }
    if (failedCount > 0) {
        showToast(`${failedCount} fichier(s) n'ont pas pu être importés.`, "error");
    }
}

function readFileAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
    });
}

// Robust Column-Aware Coordinate PDF Parser
async function parseGoodpackPDF(arrayBuffer) {
    try {
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        
        if (pdf.numPages === 0) return [];
        
        const page = await pdf.getPage(1);
        const textContent = await page.getTextContent();
        
        const items = textContent.items.map(item => ({
            text: item.str.trim(),
            x: item.transform[4],
            y: item.transform[5],
            width: item.width,
            height: item.height
        })).filter(item => item.text.length > 0);

        // Sort items by layout coordinates
        const lines = [];
        let currentLine = [];
        let lastY = null;

        const sortedByY = [...items].sort((a, b) => b.y - a.y);

        sortedByY.forEach(item => {
            if (lastY === null || Math.abs(item.y - lastY) > 5) {
                if (currentLine.length > 0) {
                    lines.push(currentLine);
                }
                currentLine = [item];
                lastY = item.y;
            } else {
                currentLine.push(item);
            }
        });
        if (currentLine.length > 0) {
            lines.push(currentLine);
        }

        const reconstructedLines = lines.map(line => {
            line.sort((a, b) => a.x - b.x);
            return line.map(item => item.text).join(' ');
        });

        const fullText = reconstructedLines.join('\n');

        // --- Metadata Extraction via Regex ---
        let itrNo = '';
        let poNo = '';
        let date = '';
        let from = '';

        const itrMatch = fullText.match(/ITR\s*(?:No|N°|N|)\.?\s*(\d{8,12})/i);
        if (itrMatch) {
            itrNo = itrMatch[1].trim();
        } else {
            const genericItr = fullText.match(/\b(5\d{9})\b/);
            if (genericItr) itrNo = genericItr[1];
        }

        const poMatch = fullText.match(/P\.O\.\s*Number\s*(\d{8,12})/i) || fullText.match(/PO\s*Number\s*(\d{8,12})/i);
        if (poMatch) {
            poNo = poMatch[1].trim();
        } else {
            const genericPo = fullText.match(/\b(4\d{9})\b/);
            if (genericPo) poNo = genericPo[1];
        }

        const dateMatches = [...fullText.matchAll(/\b(\d{2}\.\d{2}\.\d{4})\b/g)];
        if (dateMatches.length > 0) {
            date = dateMatches[0][1];
        }

        const fromMatch = fullText.match(/From\s+([^\n\r]+)/i);
        if (fromMatch) {
            from = fromMatch[1].trim();
        }

        // --- Address Extraction via Coordinate Filtering (Clean & Narrow range) ---
        // Narrow Y coordinates to Y in [485, 620] to completely exclude "ITR Qty" and "Delivery Date" lines.
        const pickupItems = items.filter(it => it.x < 270 && it.y >= 485 && it.y <= 620);
        const deliveryItems = items.filter(it => it.x >= 270 && it.y >= 485 && it.y <= 620);

        const formatAddress = (addrItems, prefixToRemove) => {
            const addrLines = [];
            let currLine = [];
            let lastYCoord = null;
            
            const sorted = [...addrItems].sort((a, b) => b.y - a.y);
            sorted.forEach(it => {
                // Filter out stray lines or headers
                const textUpper = it.text.toUpperCase();
                if (textUpper.includes("ITR QTY") || 
                    textUpper.includes("DELIVERY DATE") || 
                    textUpper.includes("SKU") || 
                    textUpper.includes("SI NO") || 
                    textUpper.includes("QTY COLLECTED") ||
                    textUpper.includes("QTY") || 
                    textUpper.includes("SI ETD") || 
                    textUpper.includes("INSTRUCTIONS TO SUPPLIER") ||
                    textUpper.includes("STAMP & SIGNATURE") ||
                    textUpper.includes("Page 1 of 3")) {
                    return;
                }

                if (lastYCoord === null || Math.abs(it.y - lastYCoord) > 5) {
                    if (currLine.length > 0) {
                        addrLines.push(currLine);
                    }
                    currLine = [it];
                    lastYCoord = it.y;
                } else {
                    currLine.push(it);
                }
            });
            if (currLine.length > 0) {
                addrLines.push(currLine);
            }

            const formatted = addrLines.map(line => {
                line.sort((a, b) => a.x - b.x);
                return line.map(it => it.text).join(' ');
            }).join('\n');

            return formatted.replace(prefixToRemove, '').trim();
        };

        let pickupAddress = formatAddress(pickupItems, /Pickup Address:\s*/i);
        let deliveryAddress = formatAddress(deliveryItems, /Delivery Address:\s*/i);

        // Fallbacks
        if (!pickupAddress) {
            const matchPickup = fullText.match(/Pickup Address:\s*(.*?)\s*Delivery Address:/is);
            if (matchPickup) pickupAddress = matchPickup[1].replace(/\s+/g, ' ').trim();
        }
        if (!deliveryAddress) {
            const matchDelivery = fullText.match(/Delivery Address:\s*(.*?)\s*(?:ITR Qty|Delivery Date)/is);
            if (matchDelivery) deliveryAddress = matchDelivery[1].replace(/\s+/g, ' ').trim();
        }

        // Clean trailing header remnants if any
        const cleanAddressJunk = (addr) => {
            return addr.split('\n')
                .filter(line => {
                    const uLine = line.toUpperCase();
                    return !uLine.includes("ITR QTY") && 
                           !uLine.includes("DELIVERY DATE") && 
                           !uLine.includes("SKU") && 
                           !uLine.includes("SI NO") && 
                           !uLine.includes("QTY");
                })
                .join('\n')
                .trim();
        };

        pickupAddress = cleanAddressJunk(pickupAddress);
        deliveryAddress = cleanAddressJunk(deliveryAddress);

        // --- Table Items Extraction ---
        const tableItems = items.filter(it => it.y >= 150 && it.y < 420);
        
        // Group items into rows
        const tableRows = [];
        tableItems.forEach(item => {
            let placed = false;
            for (let row of tableRows) {
                const avgY = row.reduce((sum, it) => sum + it.y, 0) / row.length;
                if (Math.abs(item.y - avgY) < 7) {
                    row.push(item);
                    placed = true;
                    break;
                }
            }
            if (!placed) {
                tableRows.push([item]);
            }
        });

        // Sort rows descending
        tableRows.sort((a, b) => {
            const avgYA = a.reduce((sum, it) => sum + it.y, 0) / a.length;
            const avgYB = b.reduce((sum, it) => sum + it.y, 0) / b.length;
            return avgYB - avgYA;
        });

        function getColumnIndex(x) {
            if (x < 60) return 0;       // Item No
            if (x < 250) return 1;      // Description
            if (x < 310) return 2;      // Quantity
            if (x < 350) return 3;      // UOM
            if (x < 410) return 4;      // Local Curr (Unit Price)
            if (x < 480) return 5;      // Local Curr (Net Amt)
            if (x < 540) return 6;      // Ex-rate
            return 7;                   // Net Amount
        }

        const rawPOItems = [];
        let currentItem = null;

        tableRows.forEach(row => {
            row.sort((a, b) => a.x - b.x);
            
            const cols = Array(8).fill('');
            row.forEach(item => {
                const colIdx = getColumnIndex(item.x);
                cols[colIdx] = cols[colIdx] ? (cols[colIdx] + ' ' + item.text).trim() : item.text;
            });

            const itemNo = cols[0].trim();
            const desc = cols[1].trim();
            const qty = cols[2].trim();
            const uom = cols[3].trim();
            const price = cols[4].trim();
            const netAmt = cols[5].trim();
            const netAmount = cols[7].trim();

            const isNewItem = /^\d+$/.test(itemNo);

            if (desc.toLowerCase().includes("description") || desc.toLowerCase().includes("total value")) {
                return;
            }

            if (isNewItem) {
                if (currentItem) {
                    rawPOItems.push(currentItem);
                }
                currentItem = {
                    num: itemNo,
                    desc: desc,
                    qty: parseInt(qty) || 0,
                    uom: uom,
                    price: parseFloat(price.replace(/,/g, '')) || 0,
                    netAmt: parseFloat(netAmt.replace(/,/g, '')) || 0,
                    netAmount: parseFloat(netAmount.replace(/,/g, '')) || 0
                };
            } else if (currentItem) {
                if (desc) {
                    currentItem.desc += ' ' + desc;
                }
                if (qty) currentItem.qty = parseInt(qty) || currentItem.qty;
                if (uom) currentItem.uom = uom || currentItem.uom;
                if (price) currentItem.price = parseFloat(price.replace(/,/g, '')) || currentItem.price;
                if (netAmt) currentItem.netAmt = parseFloat(netAmt.replace(/,/g, '')) || currentItem.netAmt;
                if (netAmount) currentItem.netAmount = parseFloat(netAmount.replace(/,/g, '')) || currentItem.netAmount;
            }
        });

        if (currentItem) {
            rawPOItems.push(currentItem);
        }

        // Fallback matching
        if (rawPOItems.length === 0) {
            const itemMatches = [...fullText.matchAll(/(\d{2})\s+([A-Z0-9_]+.*?)\s+(\d+)\s+CRT\s+([0-9.]+)\s+([0-9.]+)\s+[0-9.]+\s+([0-9.]+)/gi)];
            itemMatches.forEach(match => {
                rawPOItems.push({
                    num: match[1],
                    desc: match[2],
                    qty: parseInt(match[3]) || 0,
                    uom: 'CRT',
                    price: parseFloat(match[4]) || 0,
                    netAmt: parseFloat(match[5]) || 0,
                    netAmount: parseFloat(match[6]) || 0
                });
            });
        }

        // Split items by Clean Blended vs Handling
        let cleanDesc = 'IBC_CLEAN_BLENDED IBC CLEANING BLENDED RATE';
        let cleanQty = 0;
        let cleanPrice = 0.00;
        let cleanNetAmt = 0.00;
        let cleanNetAmount = 0.00;

        let handlingDesc = 'IBC_HANDLING IBC HANDLING COST';
        let handlingQty = 0;
        let handlingPrice = 0.00;
        let handlingNetAmt = 0.00;
        let handlingNetAmount = 0.00;

        rawPOItems.forEach(it => {
            const dText = it.desc.toUpperCase();
            if (dText.includes('CLEAN') || dText.includes('CLEANING')) {
                cleanDesc = it.desc;
                cleanQty = it.qty;
                cleanPrice = it.price;
                cleanNetAmt = it.netAmt;
                cleanNetAmount = it.netAmount;
            } else if (dText.includes('HANDLING')) {
                handlingDesc = it.desc;
                handlingQty = it.qty;
                handlingPrice = it.price;
                handlingNetAmt = it.netAmt;
                handlingNetAmount = it.netAmount;
            }
        });

        // Assemble the single aggregated row with scindated columns
        const aggregatedRow = {
            id: 'row_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
            itr: itrNo || 'N/A',
            po: poNo || 'N/A',
            date: date || new Date().toLocaleDateString('fr-FR'),
            from: from || 'N/A',
            pickup: pickupAddress || 'N/A',
            delivery: deliveryAddress || 'N/A',
            // Clean
            cleanDesc,
            cleanQty,
            cleanPrice,
            cleanNetAmt,
            cleanNetAmount,
            // Handling
            handlingDesc,
            handlingQty,
            handlingPrice,
            handlingNetAmt,
            handlingNetAmount
        };

        return [aggregatedRow];

    } catch (e) {
        console.error("PDF parsing failed:", e);
        return [];
    }
}

// Setup Control Panel Buttons
function setupButtons() {
    // Manual Entry
    document.getElementById('btn-manual-entry').addEventListener('click', () => {
        openManualEntryModal();
    });

    // Show PDF Versions
    document.getElementById('btn-load-sample').addEventListener('click', () => {
        openPDFListModal();
    });

    // Clear History
    document.getElementById('btn-clear-history').addEventListener('click', () => {
        if (confirm("Voulez-vous vraiment effacer tout l'historique enregistré ? Cette action est irréversible.")) {
            historyDb = [];
            saveHistoryToStorage();
            renderApp();
            showToast("Historique vidé avec succès !", "success");
        }
    });

    // Export Excel
    document.getElementById('btn-export-excel').addEventListener('click', () => {
        exportToExcel();
    });

    // Depot filtering visual pills event listeners
    const filterGroup = document.getElementById('depot-filter-group');
    filterGroup.addEventListener('click', (e) => {
        const button = e.target.closest('.filter-pill');
        if (!button) return;
        
        // Remove active class from all
        filterGroup.querySelectorAll('.filter-pill').forEach(btn => btn.classList.remove('active'));
        // Add active to current button
        button.classList.add('active');
        
        selectedDepotFilter = button.dataset.depot;
        renderApp();
        showToast(`Filtrage : ${button.textContent.trim()}`, "success");
    });
}

// Search Feature
function setupSearch() {
    const searchInput = document.getElementById('search-db');
    searchInput.addEventListener('input', () => {
        renderApp();
    });
}

// SheetJS Excel Generator with scindated columns
function exportToExcel() {
    if (historyDb.length === 0) {
        showToast("L'historique est vide. Impossible d'exporter.", "error");
        return;
    }

    try {
        const excelData = historyDb.map(row => ({
            "ITR N°": row.itr,
            "P.O. Number": row.po,
            "Date": row.date,
            "From": row.from,
            "Pickup Address": row.pickup,
            "Delivery Address": row.delivery,
            
            // Clean Columns
            "IBC_CLEAN_BLENDED Description": row.cleanDesc,
            "IBC_CLEAN_BLENDED Quantity": row.cleanQty,
            "IBC_CLEAN_BLENDED Local Curr (Unit Price)": row.cleanPrice,
            "IBC_CLEAN_BLENDED Net Amount": row.cleanNetAmount,

            // Handling Columns
            "IBC_HANDLING Description": row.handlingDesc,
            "IBC_HANDLING Quantity": row.handlingQty,
            "IBC_HANDLING Local Curr (Unit Price)": row.handlingPrice,
            "IBC_HANDLING Net Amount": row.handlingNetAmount,

            // Grand Total
            "Total PO Net Amount": (parseFloat(row.cleanNetAmount) || 0) + (parseFloat(row.handlingNetAmount) || 0)
        }));

        const worksheet = XLSX.utils.json_to_sheet(excelData);
        const workbook = XLSX.utils.book_new();
        
        // Auto-fit column widths
        const maxCols = Object.keys(excelData[0]);
        const wscols = maxCols.map(col => {
            let maxLen = col.length;
            excelData.forEach(row => {
                const val = row[col];
                if (val !== null && val !== undefined) {
                    const strLen = val.toString().length;
                    if (strLen > maxLen) maxLen = strLen;
                }
            });
            return { wch: Math.min(maxLen + 2, 40) };
        });
        worksheet['!cols'] = wscols;

        XLSX.utils.book_append_sheet(workbook, worksheet, "Goodpack PO History");
        XLSX.writeFile(workbook, `Goodpack_PO_History_${new Date().toISOString().slice(0,10)}.xlsx`);
        showToast("Historique exporté avec succès !", "success");
    } catch (e) {
        console.error("Excel generation failed:", e);
        showToast("Échec de l'export Excel.", "error");
    }
}

// Load Demo Sample Data (Aggregated in a single row)
function loadSampleData() {
    const samplePO = {
        id: 'sample_row_' + Date.now(),
        itr: "5004826972",
        po: "4501708295",
        date: "15.07.2026",
        from: "Sharon Mey (GPSA)",
        pickup: "Depot - CIABJ - MOVIS ABIDJAN\nRue Des Petroliers\nVridi zone Portuaire\nABIDJAN 01 01 BP 1569",
        delivery: "MAINLAND GROUP RARE RUBBER S.A.\nABIDJAN KOUMASSI ZONE INDUSTRIELLE\n10 BP 2229 ABIDJAN 10\nCOTE D'IVOIRE\nABIDJAN BP 2229",
        // Clean
        cleanDesc: "IBC_CLEAN_BLENDED\nIBC CLEANING BLENDED RATE",
        cleanQty: 216,
        cleanPrice: 0.70,
        cleanNetAmt: 151.20,
        cleanNetAmount: 151.20,
        // Handling
        handlingDesc: "IBC_HANDLING\nIBC HANDLING COST",
        handlingQty: 216,
        handlingPrice: 0.65,
        handlingNetAmt: 140.40,
        handlingNetAmount: 140.40,
        hasPdf: true
    };

    const isDuplicate = historyDb.some(item => item.itr === samplePO.itr);
    if (!isDuplicate) {
        historyDb = [...historyDb, samplePO];
        saveHistoryToStorage();
        renderApp();
        showToast("Données d'exemple chargées avec succès !", "success");
    }
}

// Edit Modal Form Logic
function setupModal() {
    const modal = document.getElementById('edit-modal');
    const closeBtn = document.getElementById('modal-close');
    const cancelBtn = document.getElementById('modal-cancel');
    const saveBtn = document.getElementById('modal-save');

    const closeModal = () => {
        modal.classList.remove('active');
        currentEditId = null;
    };

    closeBtn.addEventListener('click', closeModal);
    cancelBtn.addEventListener('click', closeModal);

    saveBtn.addEventListener('click', () => {
        const form = document.getElementById('edit-form');
        if (!form.reportValidity()) return;

        const rowId = document.getElementById('field-row-id').value;
        const itr = document.getElementById('field-itr').value;
        const po = document.getElementById('field-po').value;
        const date = document.getElementById('field-date').value;
        const fromVal = document.getElementById('field-from').value;
        const pickup = document.getElementById('field-pickup').value;
        const delivery = document.getElementById('field-delivery').value;

        // Clean
        const cleanQty = parseInt(document.getElementById('field-clean-qty').value) || 0;
        const cleanPrice = parseFloat(document.getElementById('field-clean-price').value) || 0;
        const cleanNetAmount = parseFloat(document.getElementById('field-clean-netamount').value) || 0;
        const cleanNetAmt = cleanNetAmount; // Aligned with net amount

        // Handling
        const handlingQty = parseInt(document.getElementById('field-handling-qty').value) || 0;
        const handlingPrice = parseFloat(document.getElementById('field-handling-price').value) || 0;
        const handlingNetAmount = parseFloat(document.getElementById('field-handling-netamount').value) || 0;
        const handlingNetAmt = handlingNetAmount; // Aligned with net amount

        // Check if ITR is duplicate
        const isDuplicateItr = historyDb.some(item => item.itr === itr && item.id !== rowId);
        if (isDuplicateItr) {
            showToast(`L'ITR N° ${itr} existe déjà dans l'historique !`, "error");
            return;
        }

        if (rowId) {
            // Edit existing row
            const index = historyDb.findIndex(item => item.id === rowId);
            if (index !== -1) {
                historyDb[index] = {
                    ...historyDb[index],
                    itr, po, date, from: fromVal, pickup, delivery,
                    cleanQty, cleanPrice, cleanNetAmt, cleanNetAmount,
                    handlingQty, handlingPrice, handlingNetAmt, handlingNetAmount
                };
                showToast("Commande mise à jour !", "success");
            }
        } else {
            // Create new manual row
            const newRow = {
                id: 'row_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
                itr, po, date, from: fromVal, pickup, delivery,
                cleanDesc: 'IBC_CLEAN_BLENDED IBC CLEANING BLENDED RATE',
                cleanQty, cleanPrice, cleanNetAmt, cleanNetAmount,
                handlingDesc: 'IBC_HANDLING IBC HANDLING COST',
                handlingQty, handlingPrice, handlingNetAmt, handlingNetAmount
            };
            historyDb.push(newRow);
            showToast("Commande ajoutée !", "success");
        }

        saveHistoryToStorage();
        renderApp();
        closeModal();
    });
}

// Open Edit Dialog Modal
window.openEditModal = function(id) {
    const item = historyDb.find(it => it.id === id);
    if (!item) return;

    currentEditId = id;
    document.getElementById('modal-title-text').innerHTML = '<i data-lucide="edit-3"></i> Modifier la commande';
    if (window.lucide) lucide.createIcons();

    // Populate Fields
    document.getElementById('field-row-id').value = item.id;
    document.getElementById('field-itr').value = item.itr;
    document.getElementById('field-po').value = item.po;
    document.getElementById('field-date').value = item.date;
    document.getElementById('field-from').value = item.from;
    document.getElementById('field-pickup').value = item.pickup;
    document.getElementById('field-delivery').value = item.delivery;

    // Clean
    document.getElementById('field-clean-qty').value = item.cleanQty || 0;
    document.getElementById('field-clean-price').value = item.cleanPrice || 0;
    document.getElementById('field-clean-netamount').value = item.cleanNetAmount || 0;

    // Handling
    document.getElementById('field-handling-qty').value = item.handlingQty || 0;
    document.getElementById('field-handling-price').value = item.handlingPrice || 0;
    document.getElementById('field-handling-netamount').value = item.handlingNetAmount || 0;

    // Show Modal
    document.getElementById('edit-modal').classList.add('active');
};

// Open New Manual Entry Modal
function openManualEntryModal() {
    currentEditId = null;
    document.getElementById('modal-title-text').innerHTML = '<i data-lucide="plus-circle"></i> Ajouter manuellement';
    if (window.lucide) lucide.createIcons();

    // Clear Fields
    document.getElementById('field-row-id').value = '';
    document.getElementById('field-itr').value = '';
    document.getElementById('field-po').value = '';
    document.getElementById('field-date').value = new Date().toLocaleDateString('fr-FR');
    document.getElementById('field-from').value = '';
    document.getElementById('field-pickup').value = '';
    document.getElementById('field-delivery').value = '';

    // Clean
    document.getElementById('field-clean-qty').value = '0';
    document.getElementById('field-clean-price').value = '0.00';
    document.getElementById('field-clean-netamount').value = '0.00';

    // Handling
    document.getElementById('field-handling-qty').value = '0';
    document.getElementById('field-handling-price').value = '0.00';
    document.getElementById('field-handling-netamount').value = '0.00';

    // Show Modal
    document.getElementById('edit-modal').classList.add('active');
}

// Delete Row
window.deleteRow = function(id) {
    if (confirm("Supprimer cette commande de l'historique ?")) {
        historyDb = historyDb.filter(item => item.id !== id);
        saveHistoryToStorage();
        renderApp();
        showToast("Commande supprimée !", "success");
    }
};

// UI Overlay HUD
function showLoading(show, message = "Extraction des données du PDF...") {
    const overlay = document.getElementById('loading-overlay');
    const text = document.getElementById('loading-text');
    text.textContent = message;
    if (show) {
        overlay.classList.add('active');
    } else {
        overlay.classList.remove('active');
    }
}

// UI Alert Notification
function showToast(message, type = "success") {
    const container = document.getElementById('toast-deck');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icon = type === "success" ? "check-circle" : "alert-circle";
    toast.innerHTML = `<i data-lucide="${icon}"></i> <span>${message}</span>`;
    
    container.appendChild(toast);
    if (window.lucide) {
        lucide.createIcons();
    }

    setTimeout(() => {
        toast.remove();
    }, 3000);
}

// ==========================================
// CLIENT-SIDE PDF DATABASE (IndexedDB)
// ==========================================
let indexedDbInstance = null;

function initIndexedDB() {
    const request = indexedDB.open("GoodpackPoDocs", 1);
    request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("pdfs")) {
            db.createObjectStore("pdfs", { keyPath: "itr" });
        }
    };
    request.onsuccess = (e) => {
        indexedDbInstance = e.target.result;
    };
    request.onerror = (e) => {
        console.error("IndexedDB initialization error:", e);
    };
}

function savePdfBlob(itr, fileName, blob) {
    if (!indexedDbInstance) return;
    try {
        const transaction = indexedDbInstance.transaction(["pdfs"], "readwrite");
        const store = transaction.objectStore("pdfs");
        store.put({ itr, fileName, blob, timestamp: Date.now() });
    } catch (e) {
        console.error("Error saving PDF blob to IndexedDB:", e);
    }
}

function getPdfBlob(itr) {
    return new Promise((resolve) => {
        if (!indexedDbInstance) return resolve(null);
        try {
            const transaction = indexedDbInstance.transaction(["pdfs"], "readonly");
            const store = transaction.objectStore("pdfs");
            const request = store.get(itr);
            request.onsuccess = (e) => {
                resolve(e.target.result ? e.target.result.blob : null);
            };
            request.onerror = () => resolve(null);
        } catch (err) {
            resolve(null);
        }
    });
}

// Visualise PO PDF
window.viewPOPDF = async function(itr) {
    if (itr === "5004826972") {
        // Render a simulated PDF for the sample PO as a fallback HTML blob
        const mockHtml = `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 40px; background-color: #f8fafc; color: #334155; }
                    .invoice-card { background: white; border: 1px solid #cbd5e1; border-radius: 12px; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.05); padding: 40px; max-width: 800px; margin: 0 auto; position: relative; }
                    .watermark { position: absolute; top: 35%; left: 15%; font-size: 80px; font-weight: 800; color: rgba(16, 185, 129, 0.08); transform: rotate(-30deg); user-select: none; }
                    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 30px; }
                    .company-logo { font-size: 24px; font-weight: 800; color: #10b981; }
                    .doc-title { text-align: right; }
                    .doc-title h1 { margin: 0; font-size: 28px; color: #1e293b; }
                    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-bottom: 30px; }
                    .info-block h4 { margin: 0 0 8px 0; font-size: 11px; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px; }
                    .info-block p { margin: 0; font-size: 14px; white-space: pre-line; line-height: 1.5; font-weight: 500; }
                    .items-table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                    .items-table th { background: #f1f5f9; text-align: left; padding: 12px; font-size: 12px; font-weight: 700; text-transform: uppercase; color: #475569; border-bottom: 2px solid #cbd5e1; }
                    .items-table td { padding: 14px 12px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
                    .grand-total { text-align: right; margin-top: 30px; font-size: 18px; font-weight: 700; color: #0f172a; }
                </style>
            </head>
            <body>
                <div class="invoice-card">
                    <div class="watermark">EXEMPLE PO</div>
                    <div class="header">
                        <div class="company-logo">GOODPACK EUROPE B.V.</div>
                        <div class="doc-title">
                            <h1>PURCHASE ORDER</h1>
                            <p style="margin: 4px 0 0 0; color: #64748b; font-weight: 500;">N° ITR: 5004826972</p>
                        </div>
                    </div>
                    
                    <div class="info-grid">
                        <div class="info-block">
                            <h4>Date & Expéditeur</h4>
                            <p><strong>Date :</strong> 15.07.2026<br><strong>De :</strong> Sharon Mey (GPSA)</p>
                        </div>
                        <div class="info-block" style="text-align: right;">
                            <h4>Numéro de Commande</h4>
                            <p><strong>P.O. Number :</strong> 4501708295</p>
                        </div>
                    </div>

                    <div class="info-grid">
                        <div class="info-block">
                            <h4>Pickup Address (Enlèvement)</h4>
                            <p>Depot - CIABJ - MOVIS ABIDJAN\nRue Des Petroliers\nVridi zone Portuaire\nABIDJAN 01 01 BP 1569</p>
                        </div>
                        <div class="info-block">
                            <h4>Delivery Address (Livraison)</h4>
                            <p>MAINLAND GROUP RARE RUBBER S.A.\nABIDJAN KOUMASSI ZONE INDUSTRIELLE\n10 BP 2229 ABIDJAN 10\nCOTE D'IVOIRE\nABIDJAN BP 2229</p>
                        </div>
                    </div>

                    <table class="items-table">
                        <thead>
                            <tr>
                                <th>Description des prestations</th>
                                <th>Quantité</th>
                                <th>Prix Unitaire</th>
                                <th style="text-align: right;">Montant Net</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td><strong>IBC_CLEAN_BLENDED</strong><br><span style="color:#64748b; font-size:11px;">IBC CLEANING BLENDED RATE</span></td>
                                <td>216</td>
                                <td>0.700 €</td>
                                <td style="text-align: right; font-weight:600;">151.20 €</td>
                            </tr>
                            <tr>
                                <td><strong>IBC_HANDLING</strong><br><span style="color:#64748b; font-size:11px;">IBC HANDLING COST</span></td>
                                <td>216</td>
                                <td>0.650 €</td>
                                <td style="text-align: right; font-weight:600;">140.40 €</td>
                            </tr>
                        </tbody>
                    </table>

                    <div class="grand-total">
                        Montant Total de la Commande : <span style="color:#10b981;">291.60 €</span>
                    </div>
                </div>
            </body>
            </html>
        `;
        const blob = new Blob([mockHtml], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        document.getElementById('pdf-frame').src = url;
        document.getElementById('pdf-viewer-title').innerHTML = `<i data-lucide="file-text"></i> PDF de démonstration - ITR N° 5004826972`;
        document.getElementById('pdf-viewer-modal').classList.add('active');
        if (window.lucide) lucide.createIcons();
        return;
    }

    const blob = await getPdfBlob(itr);
    if (!blob) {
        showToast("Fichier PDF d'origine introuvable.", "error");
        return;
    }
    const url = URL.createObjectURL(blob);
    document.getElementById('pdf-frame').src = url;
    document.getElementById('pdf-viewer-title').innerHTML = `<i data-lucide="file-text"></i> PDF de la commande - ITR N° ${itr}`;
    document.getElementById('pdf-viewer-modal').classList.add('active');
    if (window.lucide) lucide.createIcons();
};

// Show PDF Versions Modal
window.openPDFListModal = function() {
    if (!indexedDbInstance) {
        showToast("Base de données locale en cours d'initialisation...", "error");
        return;
    }

    const transaction = indexedDbInstance.transaction(["pdfs"], "readonly");
    const store = transaction.objectStore("pdfs");
    const request = store.getAll();

    request.onsuccess = (e) => {
        const uploadedPdfs = e.target.result || [];
        const container = document.getElementById('pdf-list-container');
        container.innerHTML = '';

        // Add Mock Demo PDF to list by default
        const allPdfs = [
            {
                itr: "5004826972",
                fileName: "Goodpack_Sample_PO_5004826972.pdf",
                timestamp: 1784213970000,
                isDemo: true
            },
            ...uploadedPdfs
        ];

        allPdfs.forEach(pdf => {
            const div = document.createElement('div');
            div.className = 'pdf-list-item';

            const dateStr = pdf.isDemo ? "15.07.2026" : new Date(pdf.timestamp).toLocaleDateString('fr-FR');
            const timeStr = pdf.isDemo ? "14:59" : new Date(pdf.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

            div.innerHTML = `
                <div class="pdf-item-details">
                    <span class="pdf-item-name">${pdf.fileName}</span>
                    <span class="pdf-item-meta">ITR : ${pdf.itr} • ${pdf.isDemo ? "Modèle d'exemple" : `Importé le ${dateStr} à ${timeStr}`}</span>
                </div>
                <div class="pdf-item-actions">
                    <button class="btn-icon-label view" onclick="viewPDFFromList('${pdf.itr}', ${pdf.isDemo || false})">
                        <i data-lucide="eye" style="width: 14px; height: 14px;"></i> Visualiser
                    </button>
                </div>
            `;
            container.appendChild(div);
        });

        if (window.lucide) lucide.createIcons();
        document.getElementById('pdf-list-modal').classList.add('active');
    };
};

window.viewPDFFromList = function(itr, isDemo) {
    document.getElementById('pdf-list-modal').classList.remove('active');
    
    // If user opens the demo PO, automatically import the sample data in the background if it's not already in table
    if (isDemo) {
        loadSampleData();
    }
    
    viewPOPDF(itr);
};

// Setup close actions for new PDF viewer modals
function setupPDFModalsListeners() {
    const listModal = document.getElementById('pdf-list-modal');
    const viewerModal = document.getElementById('pdf-viewer-modal');

    document.getElementById('pdf-list-close').addEventListener('click', () => listModal.classList.remove('active'));
    document.getElementById('btn-close-pdf-list').addEventListener('click', () => listModal.classList.remove('active'));
    
    document.getElementById('pdf-viewer-close').addEventListener('click', () => {
        viewerModal.classList.remove('active');
        document.getElementById('pdf-frame').src = ''; // Clean iframe src
    });
}

// Initialise IndexedDB on startup
initIndexedDB();
setupPDFModalsListeners();
