import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
export async function render(element, format, save) {
  const copy = element.cloneNode(true);
  copy.classList.add("ttCopy");
  copy.style.width = Math.max(1300, element.scrollWidth) + "px";
  document.body.append(copy);
  try {
    const width = copy.scrollWidth,
      height = copy.scrollHeight;
    const scale = Math.min(
      2,
      15000 / width,
      15000 / height,
      Math.sqrt(25000000 / (width * height)),
    );
    const canvas = await html2canvas(copy, {
      backgroundColor: "#ffffff",
      scale,
      width,
      height,
      logging: false,
      windowWidth: width + 60,
    });
    if (format === "png")
      return save(canvas.toDataURL("image/png"), "EDUCORE-jadval.png");
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });
    const ratio = Math.min(277 / canvas.width, 190 / canvas.height);
    doc.addImage(
      canvas.toDataURL("image/jpeg", 0.96),
      "JPEG",
      10,
      10,
      canvas.width * ratio,
      canvas.height * ratio,
    );
    doc.save("EDUCORE-jadval.pdf");
  } finally {
    copy.remove();
  }
}
