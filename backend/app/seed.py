"""
seed.py

Demo content so a fresh deployment isn't empty: four lectures, one of which
(lec-001) has a full transcript and notes. Only writes files that don't exist.
"""

import json
import os

from app.config import LECTURES_FILE, data_path


def seed_initial_data():
    
    # 1. Seed lectures.json if not present
    if not os.path.exists(LECTURES_FILE):
        mock_lectures = [
            {
                "id": "lec-001",
                "title": "But what is a neural network? | Chapter 1, Deep learning",
                "description": "A comprehensive overview of artificial neural networks, covering perceptrons, activation functions, backpropagation, and gradient descent. This lecture lays the foundation for understanding modern deep learning architectures.",
                "fileUrl": "https://www.youtube.com/watch?v=aircAruvnKk",
                "thumbnailUrl": None,
                "duration": 200.0,
                "status": "READY",
                "userId": "user-001",
                "createdAt": "2026-06-10T14:00:00Z",
                "updatedAt": "2026-06-10T15:05:00Z"
            },
            {
                "id": "lec-002",
                "title": "Quantum Computers Explained – Limits of Human Technology",
                "description": "Explore the basics of quantum computing including qubits, superposition, entanglement, and quantum gates. Includes practical examples of quantum algorithms like Grover's search.",
                "fileUrl": "https://www.youtube.com/watch?v=JhHMJCUmq28",
                "thumbnailUrl": None,
                "duration": 60.0,
                "status": "READY",
                "userId": "user-001",
                "createdAt": "2026-06-08T09:00:00Z",
                "updatedAt": "2026-06-08T10:30:00Z"
            },
            {
                "id": "lec-003",
                "title": "Data Structures: Tries",
                "description": "Deep dive into B-Trees, Tries, and their applications in databases and search engines. Covers insertion, deletion, and search complexity analysis.",
                "fileUrl": "https://www.youtube.com/watch?v=zIjfhVPRZCg",
                "thumbnailUrl": None,
                "duration": 60.0,
                "status": "READY",
                "userId": "user-001",
                "createdAt": "2026-06-14T11:00:00Z",
                "updatedAt": "2026-06-14T11:00:00Z"
            },
            {
                "id": "lec-004",
                "title": "Machine Learning with Python",
                "description": "Learn the basics of ML using scikit-learn. Covers regression, classification, and evaluating model performance.",
                "fileUrl": "https://www.youtube.com/watch?v=7eh4d6sabA0",
                "thumbnailUrl": None,
                "duration": 300.0,
                "status": "READY",
                "userId": "user-001",
                "createdAt": "2026-06-10T10:00:00Z",
                "updatedAt": "2026-06-10T10:00:00Z"
            }
        ]
        with open(LECTURES_FILE, "w") as f:
            json.dump(mock_lectures, f, indent=2)

    # 2. Seed lec-001 Transcript
    transcript_001_path = data_path("lec-001", "transcript")
    if not os.path.exists(transcript_001_path):
        neural_network_segments = [
            {"id": "seg-001", "text": "Welcome everyone to today's lecture on neural networks. We'll start with the very basics and work our way up to understanding how modern deep learning systems are built.", "startTime": 0.0, "endTime": 12.0},
            {"id": "seg-002", "text": "A neural network is essentially a mathematical function that maps inputs to outputs through a series of transformations. The fundamental unit is called a neuron, or perceptron, which was first introduced by Frank Rosenblatt in 1958.", "startTime": 12.0, "endTime": 28.0},
            {"id": "seg-003", "text": "Each neuron takes weighted inputs, sums them up, adds a bias term, and passes the result through an activation function. Think of it as a tiny decision-maker that fires when the combined signal exceeds a threshold.", "startTime": 28.0, "endTime": 45.0},
            {"id": "seg-004", "text": "Now, let's talk about activation functions. The simplest one is the step function — it outputs 1 if the input is above zero, and 0 otherwise. But in practice, we use smoother functions like sigmoid, tanh, and ReLU.", "startTime": 45.0, "endTime": 62.0},
            {"id": "seg-005", "text": "ReLU, or Rectified Linear Unit, has become the most popular choice. It simply outputs the input if positive, and zero otherwise. Its simplicity makes it computationally efficient and helps mitigate the vanishing gradient problem.", "startTime": 62.0, "endTime": 80.0},
            {"id": "seg-006", "text": "When we stack multiple layers of neurons, we get what's called a multi-layer perceptron or a feed-forward neural network. The layers between input and output are called hidden layers, and having more of them makes the network 'deeper'.", "startTime": 80.0, "endTime": 98.0},
            {"id": "seg-007", "text": "The magic of neural networks comes from the training process. We use an algorithm called backpropagation, which calculates how much each weight contributed to the error, and then adjusts them accordingly.", "startTime": 98.0, "endTime": 115.0},
            {"id": "seg-008", "text": "Backpropagation works by computing gradients — the partial derivatives of the loss function with respect to each weight. We then use gradient descent to update the weights in the direction that minimizes the loss.", "startTime": 115.0, "endTime": 132.0},
            {"id": "seg-009", "text": "The learning rate is a crucial hyperparameter. Too high, and the network overshoots the minimum. Too low, and training takes forever. Modern optimizers like Adam adaptively adjust the learning rate for each parameter.", "startTime": 132.0, "endTime": 150.0},
            {"id": "seg-010", "text": "Let's look at a practical example. Say we want to classify handwritten digits using the MNIST dataset. Each image is 28 by 28 pixels, giving us 784 input features.", "startTime": 150.0, "endTime": 165.0},
            {"id": "seg-011", "text": "We'd create a network with 784 input neurons, maybe two hidden layers with 128 and 64 neurons respectively, and 10 output neurons — one for each digit class. The output layer uses softmax to produce probabilities.", "startTime": 165.0, "endTime": 182.0},
            {"id": "seg-012", "text": "With just this simple architecture and proper training, we can achieve over 98% accuracy on digit recognition. This demonstrates the remarkable power of even basic neural networks when applied to real problems.", "startTime": 182.0, "endTime": 200.0}
        ]
        mock_transcript = {
            "id": "trans-001",
            "lectureId": "lec-001",
            "fullText": " ".join([s["text"] for s in neural_network_segments]),
            "language": "en",
            "segments": neural_network_segments
        }
        with open(transcript_001_path, "w") as f:
            json.dump(mock_transcript, f, indent=2)

    # 3. Seed lec-001 Notes
    notes_001_path = data_path("lec-001", "notes")
    if not os.path.exists(notes_001_path):
        mock_notes = {
            "id": "note-001",
            "lectureId": "lec-001",
            "content": "AI-generated structured notes for Introduction to Neural Networks",
            "sections": [
                {
                    "id": "note-sec-001",
                    "title": "Introduction to Neural Networks",
                    "content": "- Neural networks are mathematical functions that map inputs to outputs through transformations\n- Fundamental unit: **neuron** (perceptron), introduced by Frank Rosenblatt in 1958\n- Each neuron: weighted inputs → sum → bias → activation function",
                    "startTimestamp": 0.0,
                    "endTimestamp": 45.0,
                    "orderIndex": 0
                },
                {
                    "id": "note-sec-002",
                    "title": "Activation Functions",
                    "content": "- **Step function**: simplest, binary output (0 or 1)\n- **Sigmoid**: smooth S-curve, outputs between 0 and 1\n- **Tanh**: similar to sigmoid but outputs between -1 and 1\n- **ReLU** (Rectified Linear Unit): most popular modern choice\n  - Output = max(0, input)\n  - Computationally efficient\n  - Mitigates vanishing gradient problem",
                    "startTimestamp": 45.0,
                    "endTimestamp": 80.0,
                    "orderIndex": 1
                },
                {
                    "id": "note-sec-003",
                    "title": "Network Architecture",
                    "content": "- **Multi-layer perceptron (MLP)**: stacked layers of neurons\n- **Hidden layers**: layers between input and output\n- More hidden layers = \"deeper\" network\n- Feed-forward: data flows in one direction (input → output)",
                    "startTimestamp": 80.0,
                    "endTimestamp": 98.0,
                    "orderIndex": 2
                },
                {
                    "id": "note-sec-004",
                    "title": "Backpropagation & Training",
                    "content": "- **Backpropagation**: calculates each weight's contribution to error\n- Computes **gradients** (partial derivatives of loss w.r.t. weights)\n- **Gradient descent**: updates weights to minimize loss function\n- **Learning rate**: critical hyperparameter\n  - Too high → overshoots minimum\n  - Too low → slow convergence\n- **Adam optimizer**: adaptively adjusts learning rate per parameter",
                    "startTimestamp": 98.0,
                    "endTimestamp": 150.0,
                    "orderIndex": 3
                },
                {
                    "id": "note-sec-005",
                    "title": "Practical Example: MNIST Digit Classification",
                    "content": "- Dataset: 28×28 pixel handwritten digit images\n- Input: 784 features (flattened pixels)\n- Architecture: 784 → 128 → 64 → 10 neurons\n- Output layer: **softmax** for class probabilities\n- Achievable accuracy: **>98%** with basic architecture",
                    "startTimestamp": 150.0,
                    "endTimestamp": 200.0,
                    "orderIndex": 4
                },
                {
                    "id": "note-sec-006",
                    "title": "Key Takeaways",
                    "content": "- Neural networks are universal function approximators\n- Architecture design (layers, neurons) affects model capacity\n- Training requires careful tuning of hyperparameters\n- Even simple networks can solve complex real-world problems\n- Foundation for more advanced architectures (CNNs, RNNs, Transformers)",
                    "startTimestamp": 0.0,
                    "endTimestamp": 200.0,
                    "orderIndex": 5
                }
            ],
            "generatedAt": "2026-06-10T15:00:00Z"
        }
        with open(notes_001_path, "w") as f:
            json.dump(mock_notes, f, indent=2)

    # 4. Placeholder transcript + notes for the other demo lectures (lec-004 used to have none and 404ed) if they don't exist
    for idx, lec_id in enumerate(["lec-002", "lec-003", "lec-004"], start=2):
        tr_path = data_path(lec_id, "transcript")
        nt_path = data_path(lec_id, "notes")
        if not os.path.exists(tr_path):
            dummy_segments = [
                {"id": "seg-001", "text": f"This is the start of the lecture {lec_id}.", "startTime": 0.0, "endTime": 10.0},
                {"id": "seg-002", "text": "Here we discuss the core principles and fundamental definitions.", "startTime": 10.0, "endTime": 30.0},
                {"id": "seg-003", "text": "In conclusion, we summarized all major points and outlined the homework assignment.", "startTime": 30.0, "endTime": 60.0}
            ]
            dummy_transcript = {
                "id": f"trans-00{idx}",
                "lectureId": lec_id,
                "fullText": " ".join([s["text"] for s in dummy_segments]),
                "language": "en",
                "segments": dummy_segments
            }
            with open(tr_path, "w") as f:
                json.dump(dummy_transcript, f, indent=2)
                
        if not os.path.exists(nt_path):
            dummy_notes = {
                "id": f"note-00{idx}",
                "lectureId": lec_id,
                "content": f"AI-generated study notes for lecture {lec_id}.",
                "sections": [
                    {
                        "id": f"note-sec-00{idx}-1",
                        "title": "Lecture Overview",
                        "content": "- This lecture covers the fundamental concepts of this course.\n- Pay close attention to definitions and slide notes.",
                        "startTimestamp": 0.0,
                        "endTimestamp": 60.0,
                        "orderIndex": 0
                    }
                ],
                "generatedAt": "2026-06-12T10:00:00Z"
            }
            with open(nt_path, "w") as f:
                json.dump(dummy_notes, f, indent=2)
