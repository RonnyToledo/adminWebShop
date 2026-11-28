import jsPDF from "jspdf";
import "jspdf-autotable";

const toNumber = (value, fallback = 0) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

// Los pedidos migrados guardan agregados como {cantidad, valor, nombre};
// los nuevos like {cant, price, name}. Normalizamos para no depender del origen.
function normalizeAgregado(agregado) {
  return {
    cant: toNumber(agregado?.cant ?? agregado?.cantidad, 0),
    price: toNumber(agregado?.price ?? agregado?.valor, 0),
    name: agregado?.name ?? agregado?.nombre ?? "Agregado",
  };
}

function agregadosDe(producto) {
  const lista = producto?.agregados;
  return Array.isArray(lista) ? lista.map(normalizeAgregado) : [];
}

function conversionRate(store) {
  return toNumber(store?.moneda_default?.valor, 1) || 1;
}

export async function exportToPDF(pedidos) {
  const doc = new jsPDF();

  doc.text("Pedidos en Espera", 14, 15);

  let totalGlobal = 0; // Variable para el precio total global

  // Recorrer los pedidos
  pedidos.map((pedido, pedidoIndex) => {
    // Agregar un encabezado con el nombre del cliente y el número de pedido
    doc.text(
      `Pedido #${pedidoIndex + 1} - Cliente: ${pedido.nombre}\n`,
      14,
      doc.lastAutoTable ? doc.lastAutoTable.finalY + 8 : 28,
    );

    const productos = [];
    let totalPedido = 0; // Variable para el precio total de cada pedido

    // Recorrer los productos del pedido
    (Array.isArray(pedido.desc?.pedido) ? pedido.desc.pedido : []).forEach(
      (producto) => {
        const price = toNumber(producto.price);
        const cant = toNumber(producto.Cant);
        if (cant > 0) {
          const totalProducto = cant * price;
          totalPedido += totalProducto; // Agregar al total del pedido

          productos.push([
            "No disponible", // Columna de imagen que se omite
            producto.title,
            `$${price.toFixed(2)}`,
            cant,
            `$${totalProducto.toFixed(2)}`,
          ]);
        }
        // Si el producto tiene agregados, agregarlos a la tabla
        agregadosDe(producto).forEach((agregado) => {
          if (agregado.cant > 0) {
            const totalAgregado = agregado.cant * (price + agregado.price);
            totalPedido += totalAgregado; // Agregar al total del pedido

            productos.push([
              "No disponible", // Columna de imagen que se omite
              `${producto.title} - ${agregado.name} (agregado)`,
              `$${(price + agregado.price).toFixed(2)}`,
              agregado.cant,
              `$${totalAgregado.toFixed(2)}`,
            ]);
          }
        });
      },
    );

    // Agregar el total de la venta al final de la tabla
    productos.push([
      "", // Columna de imagen que se omite
      "Total del Pedido",
      "",
      "",
      `$${totalPedido.toFixed(2)}`,
    ]);

    // Generar la tabla en el PDF
    doc.autoTable({
      head: [["Imagen", "Título", "Precio Unitario", "Cantidad", "Total"]],
      body: productos,
      startY: doc.lastAutoTable ? doc.lastAutoTable.finalY + 10 : 30,
      columnStyles: {
        0: { cellWidth: 20 }, // Deja espacio para la columna de imagen (sin usar)
      },
    });

    // Agregar el precio total del pedido a la variable global
    totalGlobal += totalPedido;
  });

  // Agregar el precio global al final del documento
  doc.text(
    `Total Global de Ventas: $${totalGlobal.toFixed(2)}`,
    14,
    doc.lastAutoTable ? doc.lastAutoTable.finalY + 10 : 30,
  );

  // Guardar el archivo PDF generado con el nombre de los pedidos
  const fileName = `pedidos-en-espera-${new Date().toISOString()}.pdf`;
  doc.save(fileName);
}

export async function sendToWhatsApp(pedidos, store, _setWebshop, _setWhatsApp) {
  const rate = conversionRate(store);
  const currency = store?.moneda_default?.moneda ?? "";
  let mensaje = "";
  let totalPedido = 0; // Variable para el precio total de cada pedido

  pedidos.forEach((compra, index) => {
    const desc = compra.desc ?? {};
    const code = desc.code ?? { discount: 0, name: "" };
    const discount = toNumber(code.discount) / 100;
    const total = toNumber(desc.total);
    const paymentLabel =
      desc.pago === "cash"
        ? "Efectivo"
        : desc.pago === "card"
          ? "Tarjeta"
          : "Transferencia";

    mensaje += `Pedido #${index + 1} de ${compra.nombre}:\n
    - Metodo de envio: ${
      desc.envio === "pickup" ? "Recoger en Tienda" : "Envío a Domicilio"
    }\n
    - Tipo de Pago: ${paymentLabel}\n
    ${
      desc.envio !== "pickup" && (desc.provincia || desc.municipio)
        ? `- Provincia: ${desc.provincia ?? ""}\n- Municipio: ${desc.municipio ?? ""}\n`
        : ""
    }
    - ID de Venta: ${compra.UID_Venta}\n
    - Productos:\n`;

    (Array.isArray(desc.pedido) ? desc.pedido : []).forEach((producto, i) => {
      const price = toNumber(producto.price);
      const cant = toNumber(producto.Cant);
      if (cant > 0) {
        mensaje += `   ${i + 1}. ${producto.title} x${cant}: ${(
          cant *
          price *
          rate
        ).toFixed(2)}\n`;
      }
      agregadosDe(producto).forEach((agregado) => {
        if (agregado.cant > 0) {
          mensaje += `   . ${producto.title}-${agregado.name} x${agregado.cant}: ${(
            (price + agregado.price) *
            agregado.cant *
            rate
          ).toFixed(2)}\n`;
        }
      });
    });

    const lineTotal = total * (1 - discount);
    mensaje += `- Total de la orden: ${lineTotal.toFixed(2)} ${currency}\n`;
    mensaje += `${code.name ? `- Codigo de Descuento: ${code.name}` : ""}\n\n`;
    totalPedido += lineTotal;
  });

  mensaje += `- Total de la orden: ${totalPedido.toFixed(2)} ${currency}`;
  // Codificar el mensaje para la URL
  const encodedMessage = encodeURIComponent(mensaje);

  // Abrir WhatsApp Web con el mensaje
  window.open(`https://wa.me/${store?.cell}?text=${encodedMessage}`, "_blank");
}
