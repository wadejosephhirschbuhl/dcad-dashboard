import jsPDF from "jspdf";

export async function exportDashboardToPdf(
  elementId: string,
  teamName: string,
  startDate: string,
  endDate: string
) {
  const element = document.getElementById(elementId);
  if (!element) {
    alert("Could not find dashboard content to export.");
    return;
  }

  try {
    // Dynamically import html2canvas to avoid SSR issues
    const html2canvas = (await import("html2canvas")).default;

    // Temporarily override any lab() colors that html2canvas can't handle
    const style = document.createElement("style");
    style.id = "pdf-export-overrides";
    style.textContent = `
      * {
        color-scheme: dark !important;
      }
    `;
    document.head.appendChild(style);

    // Small delay to let styles apply
    await new Promise((r) => setTimeout(r, 100));

    const canvas = await html2canvas(element, {
      scale: 1.5,
      useCORS: true,
      backgroundColor: "#111827",
      logging: false,
      ignoreElements: (el) => {
        // Skip elements that might cause color parsing issues
        const tag = el.tagName?.toLowerCase();
        return tag === "iframe" || tag === "video";
      },
      onclone: (clonedDoc) => {
        // Fix any problematic color values in the cloned document
        const allElements = clonedDoc.querySelectorAll("*");
        allElements.forEach((el) => {
          const htmlEl = el as HTMLElement;
          const computed = window.getComputedStyle(htmlEl);

          // Remove any lab() color values that html2canvas can't parse
          if (
            computed.color?.includes("lab") ||
            computed.backgroundColor?.includes("lab")
          ) {
            htmlEl.style.color = "#ffffff";
            htmlEl.style.backgroundColor = "transparent";
          }
        });
      },
    });

    // Remove the temporary style override
    const overrideStyle = document.getElementById("pdf-export-overrides");
    if (overrideStyle) overrideStyle.remove();

    const imgData = canvas.toDataURL("image/png");

    // A4 landscape
    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    // Split across pages if needed
    let yPosition = 0;
    let remainingHeight = imgHeight;

    while (remainingHeight > 0) {
      pdf.addImage(imgData, "PNG", 0, -yPosition, imgWidth, imgHeight);
      remainingHeight -= pageHeight;
      yPosition += pageHeight;
      if (remainingHeight > 0) {
        pdf.addPage();
      }
    }

    // Footer on each page
    const totalPages = pdf.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      pdf.setPage(i);
      pdf.setFontSize(8);
      pdf.setTextColor(150, 150, 150);
      pdf.text(
        `${teamName} | ${startDate} to ${endDate} | Page ${i} of ${totalPages}`,
        pageWidth / 2,
        pageHeight - 3,
        { align: "center" }
      );
    }

    const filename = `${teamName.replace(/[^a-z0-9]/gi, "_")}_${startDate}_to_${endDate}.pdf`;
    pdf.save(filename);
  } catch (error) {
    console.error("PDF export failed:", error);
    alert("PDF export failed. Please try again.");
  }
}