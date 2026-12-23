/** Shapes stored records into what the page shows. The sample data and a copy go through the same code. */
export const panelView = ({ customers, enquiries }) => {
  const customerById = new Map(customers.map((customer) => [customer.id, customer]));

  return {
    enquiries: enquiries
      .toSorted((a, b) => b.received_at - a.received_at)
      .map((enquiry) => {
        const customer = customerById.get(enquiry.customer_id);
        return {
          id: enquiry.id,
          subject: enquiry.subject,
          body: enquiry.body,
          status: enquiry.status,
          receivedAt: enquiry.received_at,
          customer: { id: customer.id, name: customer.name, person: customer.person, email: customer.email },
        };
      }),
  };
};
